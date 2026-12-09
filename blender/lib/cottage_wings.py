"""The two wings of the L (task 51): the studio along wall L and the apothecary along wall R.

Most of their furniture comes from the cottage as it was (three rooms in a row, task 46), modelled in that house's
coordinates: -X its back wall (x = -XI), the rooms along Y. Each piece is set down in the new house by a placement
(the CB builder's `xf`): the studio turned a quarter so its back wall lies along wall L, the apothecary moved so its
back wall lies along wall R. What hung on the old end walls (the mirror, the herbs, the gramophone) is placed anew."""
import math
import random

from mathutils import Matrix, Vector

from .cottage_base import (
    BEAM, BEAM_D, BOOKS, BRASS, BUMPER, CB, CREAM, D, E, GLASS, INK, IRON, L, LEAF, LEAF_D, LEATHER, MUSTARD, POT, R,
    ROSE, RUBBER, RUST, SAGE, STEEL, STONE, STONE_D, T, TEAL, WALL_L, WALL_R, WOOD, WOOD_D, WOOD_L, XS, YA, arc, lantern,
    leafy, mix, sconce, srgb, wall_lantern,
)
from .cottage_shell import WIN_APO, WIN_STUDIO
from .util import PAL

RNG = random.Random(37)

# the old house's frame: its back wall's inner face, the apothecary's end
XI = 1.65
A1 = 6.1
BACK = Matrix(((0, 0, -1, -XI), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # its back wall: u along +Y, v up, w out

# old (x, y) -> new: the studio turned a quarter (its back wall onto wall L, its hearth end toward the living room)
XF_S = Matrix.Translation((4.95, XI, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')
# the apothecary moved (its back wall onto wall R, the cabinet at u = 8.9)
XF_A = Matrix.Translation((XI, 4.65, 0))
# the gramophone: the old end wall onto wall R, the cabinet's middle at u = 7.42
XF_G = Matrix.Translation((A1, 6.82, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')


def old_s(X, Y):
    """A point in the new studio, in the old studio's coordinates."""
    return Vector((Y - XI, 4.95 - X))


# ---------------------------------------------------------------------------------------------------- the studio

def barbell(b, c, plates, length=2.2, r_plate=0.225):
    """A barbell along Y through c, loaded the same both sides: `plates` (colour, thickness, radius) inside out."""
    M = Matrix.Translation(c) @ Matrix.Rotation(R(-90), 4, 'X')        # local +Z: world +Y
    half = length / 2
    b.cyl((0, 0, -0.62), 0.014, 0.014, 1.24, STEEL, seg=12, jit=0, mtx=M)
    for s in (-1, 1):
        z0 = 0.64 if s > 0 else -half
        b.cyl((0, 0, z0), 0.025, 0.025, half - 0.64, STEEL, seg=14, jit=0, mtx=M)
        b.cyl((0, 0, 0.62 if s > 0 else -0.66), 0.038, 0.038, 0.04, STEEL, seg=14, jit=0, mtx=M)
        z = 0.67
        for col, th, rad in plates:
            z0 = z if s > 0 else -z - th
            b.cyl((0, 0, z0), rad, rad, th, col, seg=28, jit=0.01, mtx=M)
            # the hub and the rim stand 4 mm proud of each face: half the 8 mm gap, so neighbours meet but never overlap
            b.cyl((0, 0, z0 - 0.004), 0.05, 0.05, th + 0.008, STEEL, seg=14, jit=0, mtx=M)
            b.ring(rad - 0.004, rad - 0.03, th + 0.008, mix(col, INK, 0.25), seg=28,
                   frame=M @ Matrix.Translation((0, 0, z0 - 0.004)))
            z += th + 0.008
        cz = z if s > 0 else -z - 0.03
        b.cyl((0, 0, cz), 0.042, 0.042, 0.03, RUST, seg=14, jit=0, mtx=M)



def lifting(coll):
    """The studio's lifting setup: a power rack with a racked bar over a leather bench, a platform with a loaded
    deadlift bar, a dumbbell rack, a plate tree, kettlebells, and the chalkboard training log. Modelled in the old studio's coordinates (see XF_S)."""
    b = CB(XF_S)
    rng = random.Random(26)
    # ---- the power rack
    rx0, rx1, ry0, ry1 = -1.38, -0.44, -4.75, -3.65
    for x in (rx0, rx1):
        for y in (ry0, ry1):
            b.box((x, y, 1.125), (0.07, 0.07, 2.25), IRON, bevel=0.005, jit=0)
    for y in (ry0, ry1):
        b.box(((rx0 + rx1) / 2, y, 0.025), (rx1 - rx0 + 0.3, 0.09, 0.05), IRON, bevel=0.005, jit=0)
        b.box(((rx0 + rx1) / 2, y, 2.212), (rx1 - rx0, 0.062, 0.062), IRON, bevel=0.005, jit=0)
        # spotter arms and their caps
        b.box(((rx0 + rx1) / 2, y + (0.065 if y < -4 else -0.065), 0.64), (rx1 - rx0 + 0.04, 0.05, 0.05), IRON, jit=0)
        for x in (rx0 - 0.03, rx1 + 0.03):
            b.box((x, y + (0.065 if y < -4 else -0.065), 0.64), (0.02, 0.06, 0.06), RUST, jit=0)
    b.box((rx0, (ry0 + ry1) / 2, 2.21), (0.05, ry1 - ry0, 0.05), IRON, bevel=0.005, jit=0)
    b.cyl((0, 0, 0), 0.016, 0.016, ry1 - ry0 + 0.22, STEEL, seg=12, jit=0,
          mtx=Matrix.Translation((rx1 + 0.02, ry0 - 0.11, 2.19)) @ Matrix.Rotation(R(-90), 4, 'X'))
    for y in (ry0, ry1):
        for z in [0.3 + 0.075 * k for k in range(24)]:
            b.box((rx1 + 0.0365, y, z), (0.004, 0.02, 0.02), INK, jit=0)
        # J-hooks
        b.box((rx1 + 0.06, y + (0.02 if y < -4 else -0.02), 1.06), (0.06, 0.03, 0.05), RUST, jit=0)
        b.box((rx1 + 0.085, y + (0.02 if y < -4 else -0.02), 1.11), (0.012, 0.03, 0.05), RUST, jit=0)
    barbell(b, Vector((rx1 + 0.07, (ry0 + ry1) / 2, 1.115)), [(BUMPER['blue'], 0.06, 0.225), (BUMPER['yellow'], 0.05, 0.225),
                                                              (BUMPER['grey'], 0.03, 0.13)])
    # plate horns on the back uprights
    for y, s in ((ry0, -1), (ry1, 1)):
        for z, cols in ((0.36, (BUMPER['red'], BUMPER['red'])), (0.85, (BUMPER['green'], BUMPER['grey']))):
            Mh = Matrix.Translation((rx0, y + s * 0.035, z)) @ Matrix.Rotation(R(90 * -s), 4, 'X')
            b.cyl((0, 0, 0), 0.025, 0.025, 0.2, STEEL, seg=12, jit=0, mtx=Mh)
            off = 0.02
            for k, col in enumerate(cols):
                rad = 0.225 if col is not BUMPER['grey'] else 0.13
                b.cyl((0, 0, off), rad, rad, 0.05, col, seg=28, jit=0.01, mtx=Mh)
                b.cyl((0, 0, off - 0.003), 0.05, 0.05, 0.056, STEEL, seg=14, jit=0, mtx=Mh)   # 1 mm short of the next hub
                off += 0.057
    # the bench, inside the rack under the bar: a leather pad on a steel frame
    bx0, bx1, by = -1.32, -0.18, (ry0 + ry1) / 2
    b.box(((bx0 + bx1) / 2, by, 0.445), (bx1 - bx0, 0.29, 0.07), LEATHER, bevel=0.02, jit=0.01)
    b.box(((bx0 + bx1) / 2, by, 0.405), (bx1 - bx0 - 0.02, 0.3, 0.012), mix(LEATHER, CREAM, 0.35), jit=0)
    b.box(((bx0 + bx1) / 2, by, 0.385), (bx1 - bx0 - 0.08, 0.24, 0.025), IRON, jit=0)
    b.box(((bx0 + bx1) / 2, by, 0.25), (bx1 - bx0 - 0.3, 0.06, 0.06), IRON, jit=0)
    for x in (bx0 + 0.1, bx1 - 0.1):
        b.box((x, by, 0.2), (0.06, 0.06, 0.37), IRON, jit=0)
        b.box((x, by, 0.025), (0.08, 0.46, 0.05), IRON, bevel=0.006, jit=0)
        for s in (-1, 1):
            b.cyl((x, by + s * 0.21, 0.0), 0.025, 0.025, 0.012, RUBBER, seg=8, jit=0)
    # ---- the platform: an oak centre between rubber pads, in a steel frame; a loaded bar on it
    px0, px1, py0, py1 = -0.22, 1.5, -5.1, -3.06
    pz = 0.035
    b.box(((px0 + px1) / 2, (py0 + py1) / 2, pz / 2 - 0.001), (px1 - px0, py1 - py0, pz - 0.002), RUBBER, jit=0)
    nb = 6
    cy0, cy1 = -4.47, -3.69
    for k in range(nb):
        y = cy0 + (k + 0.5) * (cy1 - cy0) / nb
        b.box(((px0 + px1) / 2, y, pz + 0.001), (px1 - px0 - 0.02, (cy1 - cy0) / nb - 0.004, 0.006),
              mix(srgb('#cfa577'), srgb('#b88d62'), rng.random()), 'M_Wood', jit=0.03)
    for y in (py0, py1):
        b.box(((px0 + px1) / 2, y, pz / 2), (px1 - px0 + 0.02, 0.02, pz + 0.006), STEEL, jit=0)
    for x in (px0, px1):
        b.box((x, (py0 + py1) / 2, pz / 2), (0.02, py1 - py0 - 0.02, pz + 0.006), STEEL, jit=0)
    barbell(b, Vector((0.7, (cy0 + cy1) / 2, pz + 0.225)), [(BUMPER['red'], 0.07, 0.225), (BUMPER['blue'], 0.06, 0.225),
                                                             (BUMPER['green'], 0.045, 0.225)])
    # chalk in a tub at the platform's corner
    ch = Vector((1.32, -5.0, pz + 0.004))
    b.lathe(tuple(ch), [(0, 0), (0.1, 0), (0.12, 0.17), (0.11, 0.175), (0.095, 0.02), (0, 0.02)], CREAM, seg=16)
    b.ico(tuple(ch + Vector((0, 0, 0.1))), 0.085, srgb('#f8f4ec'), sub=2, scale=(1, 1, 0.5), noise_amt=0.08)
    # ---- dumbbells on a two-tier rack against the back wall
    dy0, dy1 = -3.42, -2.5
    for y in (dy0 + 0.03, dy1 - 0.03):
        for x in (-XI + 0.06, -XI + 0.4):
            b.box((x, y, 0.4), (0.04, 0.04, 0.8), IRON, jit=0)
        b.box((-XI + 0.25, y, 0.03), (0.42, 0.05, 0.05), IRON, jit=0)
    for z, xa in ((0.38, -XI + 0.27), (0.74, -XI + 0.2)):
        b.box((xa, (dy0 + dy1) / 2, z), (0.32, dy1 - dy0, 0.025), IRON, jit=0)
    sizes = (0.042, 0.048, 0.055, 0.062)
    for k, (z, xa) in enumerate(((0.38, -XI + 0.27), (0.74, -XI + 0.2))):
        for j in range(4):
            y = dy0 + 0.13 + j * 0.22
            rr = sizes[(j + k * 2) % 4] * (1.0 if k == 0 else 0.86)
            Md = Matrix.Translation((xa, y, z + 0.0125 + rr * 0.87)) @ Matrix.Rotation(R(90), 4, 'Y')
            b.cyl((0, 0, -0.07), 0.015, 0.015, 0.14, STEEL, seg=10, jit=0, mtx=Md)
            for s in (-1, 1):
                b.cyl((0, 0, s * 0.07 + (0 if s > 0 else -0.08)), rr, rr, 0.08, IRON, seg=6, jit=0, mtx=Md)
                b.cyl((0, 0, s * 0.07 + (0.006 if s > 0 else -0.016)), rr + 0.003, rr + 0.003, 0.01,
                      (BUMPER['red'], BUMPER['blue'], BUMPER['yellow'], BUMPER['green'])[(j + k) % 4], seg=6, jit=0, mtx=Md)
    # ---- the plate tree, by the mirror
    pt = Vector((1.1, -5.72, 0))
    for a, h in ((0, 0.05), (90, 0.044)):
        b.box(tuple(pt + Vector((0, 0, h / 2))), (0.58, 0.07, h), IRON, rot=R(a + 45), bevel=0.005, jit=0)
    b.cyl(tuple(pt), 0.035, 0.035, 1.15, IRON, seg=10, jit=0)
    for k, (z, s, plates) in enumerate(((0.28, 1, ((BUMPER['red'], 0.225), (BUMPER['blue'], 0.225))),
                                        (0.28, -1, ((BUMPER['yellow'], 0.225), (BUMPER['green'], 0.225))),
                                        (0.7, 1, ((BUMPER['grey'], 0.16), (BUMPER['grey'], 0.16))),
                                        (0.7, -1, ((BUMPER['grey'], 0.13),)), (1.0, 1, ((BUMPER['grey'], 0.11),)))):
        Mh = Matrix.Translation(pt + Vector((0, 0, z))) @ Matrix.Rotation(R(90 * s), 4, 'Y')
        b.cyl((0, 0, 0.03), 0.022, 0.022, 0.22, STEEL, seg=10, jit=0, mtx=Mh)
        off = 0.04
        for col, rad in plates:
            b.cyl((0, 0, off), rad, rad, 0.05, col, seg=28, jit=0.01, mtx=Mh)
            b.cyl((0, 0, off - 0.003), 0.045, 0.045, 0.056, STEEL, seg=12, jit=0, mtx=Mh)   # 1 mm short of the next hub
            off += 0.057
    # ---- kettlebells in a row off the platform's end
    for k, (x, rr, col) in enumerate(((0.6, 0.105, srgb('#5d6a7c')), (0.92, 0.09, RUST), (1.2, 0.078, TEAL))):
        kb = Vector((x, -2.74, 0))
        b.ico(tuple(kb + Vector((0, 0, rr * 0.95))), rr, col, sub=2, scale=(1.0, 1.0, 0.94), jit=0.01)
        b.cyl(tuple(kb), rr * 0.62, rr * 0.7, 0.016, col, seg=14, jit=0)
        hz = rr * 1.75
        pts = [kb + Vector((math.cos(a) * rr * 0.62, 0, hz + math.sin(a) * rr * 0.55)) for a in
               [math.pi * (1 - k2 / 8) for k2 in range(9)]]
        pts = [kb + Vector((-rr * 0.62, 0, rr * 1.4))] + pts + [kb + Vector((rr * 0.62, 0, rr * 1.4))]
        b.tube(pts, [rr * 0.17] * len(pts), mix(col, INK, 0.3), seg=8)
    # ---- the training log: a chalkboard over the dumbbells (the thing to click)
    Fc = BACK @ Matrix.Translation((-2.96, 1.66, 0))
    b.box((0, 0, -0.02), (0.88, 0.62, 0.04), BEAM, 'M_Wood', bevel=0.006, mtx=Fc)
    b.box((0, 0, -0.03), (0.78, 0.52, 0.03), srgb('#33423c'), jit=0.02, mtx=Fc)
    chalk = srgb('#ece8dc')
    b.box((-0.2, 0.19, -0.048), (0.3, 0.022, 0.004), chalk, jit=0, mtx=Fc)
    for k in range(4):
        b.box((-0.25, 0.08 - k * 0.075, -0.048), (0.18 + rng.uniform(-0.04, 0.05), 0.014, 0.004), chalk, jit=0, mtx=Fc)
        b.box((-0.06, 0.08 - k * 0.075, -0.048), (0.07, 0.014, 0.004), chalk, jit=0, mtx=Fc)
    for k, h in enumerate((0.1, 0.16, 0.14, 0.22, 0.27)):
        b.box((0.11 + k * 0.05, -0.17 + h / 2, -0.048), (0.03, h, 0.004), chalk, jit=0, mtx=Fc)
    b.box((0.21, -0.18, -0.048), (0.28, 0.01, 0.004), chalk, jit=0, mtx=Fc)
    b.box((0, -0.335, -0.05), (0.8, 0.03, 0.08), BEAM_D, 'M_Wood', mtx=Fc)
    for k in range(2):
        b.cyl((0, 0, 0), 0.008, 0.008, 0.07, chalk, seg=6, jit=0,
              mtx=Fc @ Matrix.Translation((-0.2 + k * 0.12, -0.315, -0.06)) @ Matrix.Rotation(R(90), 4, 'Y'))
    b.build('LiftingSet', coll, extras={'hotspot': 'lifting'})
    return XF_S @ Vector(((rx0 + px1) / 2 - 0.1, (ry0 + ry1) / 2, 0.9))


def studio_decor(coll):
    """A leaning mirror at the studio's far end, the banner over the rack, lanterns, a towel, a roller and a mat,
    and a plant on the sill. In the old studio's coordinates (XF_S) like the lifting set."""
    b, g = CB(XF_S), CB(XF_S)
    rng = random.Random(12)
    # the mirror, leaning on the back wall between its last post and the corner post: oak frame, pale glass, glints
    mu = old_s(11.1, 0)[1]
    Fm = BACK @ Matrix.Translation((mu, 0.0, -0.22)) @ Matrix.Rotation(R(6), 4, 'X')
    mw, mh = 0.56, 1.6
    mc = mh / 2 + 0.08
    for s in (-1, 1):
        b.box((s * (mw / 2 + 0.04), mc, -0.022), (0.08, mh + 0.16, 0.042), WOOD, 'M_Wood', bevel=0.008, mtx=Fm)
        b.box((0, mc + s * (mh / 2 + 0.04), -0.022), (mw, 0.08, 0.042), WOOD, 'M_Wood', bevel=0.008, mtx=Fm)
        for s2 in (-1, 1):
            b.cyl((0, 0, 0), 0.026, 0.026, 0.012, BRASS, seg=10, jit=0,
                  mtx=Fm @ Matrix.Translation((s * (mw / 2 + 0.04), mc + s2 * (mh / 2 + 0.04), -0.055)))
    b.box((0, mc, -0.012), (mw, mh, 0.02), srgb('#d6e2e8'), jit=0, mtx=Fm)
    for du, wid in ((-0.14, 0.07), (0.02, 0.03), (0.17, 0.05)):
        b.box((du, mc + 0.05, -0.025), (wid, mh * 0.9, 0.004), srgb('#f1f6f8'), rot=R(-14), jit=0, mtx=Fm)
    # the banner over the rack: a rust pennant with a cream border and a kettlebell
    Fb = BACK @ Matrix.Translation((-4.2, 1.72, 0))
    b.beam(Fb @ Vector((-0.42, 0.74, -0.06)), Fb @ Vector((0.42, 0.74, -0.06)), 0.024, 0.024, BEAM_D, 'M_Wood', jit=0)
    for s in (-1, 1):
        b.ico(tuple(Fb @ Vector((s * 0.44, 0.74, -0.06))), 0.028, BRASS, sub=1)
        b.beam(Fb @ Vector((s * 0.3, 0.74, -0.012)), Fb @ Vector((s * 0.3, 0.74, -0.06)), 0.014, 0.014, IRON, jit=0)
    pen = [(-0.32, 0.12), (0.0, -0.02), (0.32, 0.12), (0.32, 0.72), (-0.32, 0.72)]
    b.extrude(pen, 0.012, RUST, frame=Fb @ Matrix.Translation((0, 0, -0.05)), jit=0.02)
    for (u0, v0, u1, v1) in ((-0.32, 0.12, 0.0, -0.02), (0.0, -0.02, 0.32, 0.12)):
        b.beam(Fb @ Vector((u0, v0 + 0.03, -0.0535)), Fb @ Vector((u1, v1 + 0.03, -0.0535)), 0.025, 0.003, CREAM, jit=0,
               up=Vector((1, 0, 0)))
    for s in (-1, 1):
        b.box((s * 0.29, 0.41, -0.0535), (0.025, 0.52, 0.003), CREAM, jit=0, mtx=Fb)
    b.box((0, 0.69, -0.0535), (0.6, 0.025, 0.003), CREAM, jit=0, mtx=Fb)
    b.cyl((0, 0, 0), 0.095, 0.095, 0.003, CREAM, seg=20, jit=0, mtx=Fb @ Matrix.Translation((0, 0.33, -0.054)))
    b.cyl((0, 0, 0), 0.08, 0.08, 0.004, mix(CREAM, RUST, 0.15), seg=20, jit=0, mtx=Fb @ Matrix.Translation((0, 0.33, -0.058)))
    b.ring(0.075, 0.045, 0.004, CREAM, seg=16, frame=Fb @ Matrix.Translation((0, 0.46, -0.062)))
    # lanterns: one by the threshold, one on the post beyond the window
    l0 = wall_lantern(b, g, BACK, old_s(7.18, 0)[1], 2.24)
    l1 = wall_lantern(b, g, BACK, old_s(10.65, 0)[1], 2.24, reach=0.3)
    # a towel over the spotter arm, a foam roller and a rolled mat by the plate tree, a water bottle by the bench
    ty = -3.65 - 0.065          # the +Y spotter arm
    b.box((-0.66, ty, 0.673), (0.2, 0.09, 0.016), CREAM, jit=0.02)
    b.box((-0.66, ty + 0.051, 0.51), (0.2, 0.012, 0.32), CREAM, jit=0.02)
    for k in range(2):
        b.box((-0.66, ty + 0.0595, 0.43 + k * 0.08), (0.2, 0.005, 0.02), TEAL, jit=0)
    b.cyl((0, 0, 0), 0.075, 0.075, 0.46, TEAL, seg=14, jit=0.02,
          mtx=Matrix.Translation((1.95, -6.05, 0.075)) @ Matrix.Rotation(R(90), 4, 'Y') @ Matrix.Translation((0, 0, -0.23)))
    b.cyl((0, 0, 0), 0.06, 0.06, 0.62, SAGE, seg=14, jit=0.02,
          mtx=Matrix.Translation((2.05, -6.35, 0)) @ Matrix.Rotation(R(-14), 4, 'Y'))
    b.cyl((0, 0, 0), 0.062, 0.062, 0.02, mix(SAGE, CREAM, 0.4), seg=14, jit=0,
          mtx=Matrix.Translation((2.05, -6.35, 0)) @ Matrix.Rotation(R(-14), 4, 'Y') @ Matrix.Translation((0, 0, 0.61)))
    wb = Vector((-0.3, -3.3, 0))
    b.lathe(tuple(wb), [(0, 0), (0.036, 0), (0.036, 0.19), (0.016, 0.22), (0.016, 0.235), (0, 0.235)], TEAL, seg=12)
    b.cyl(tuple(wb + Vector((0, 0, 0.225))), 0.018, 0.018, 0.03, INK, seg=10)
    # a plant on the window sill
    sp = Vector((-XI + 0.075, old_s(WIN_STUDIO['u'], 0)[1] + 0.12, WIN_STUDIO['v0'] - 0.025))
    b.cyl(tuple(sp), 0.05, 0.06, 0.1, POT, 'M_Roof', seg=10)
    for k in range(6):
        a = 2 * math.pi * k / 6
        b.ico(tuple(sp + Vector((math.cos(a) * 0.05, math.sin(a) * 0.06, 0.15 + rng.uniform(0, 0.06)))), 0.045,
              mix(LEAF, LEAF_D, rng.random()), sub=1, scale=(1, 1, 1.3))
    # a snake plant in a tall pot by the threshold, on the room's open side
    pp = Vector((2.35, -2.45, 0))
    b.lathe(tuple(pp), [(0, 0), (0.12, 0), (0.15, 0.36), (0.16, 0.38), (0, 0.36)], srgb('#e9ddc8'), 'M_Roof', seg=14)
    for k in range(11):
        a = 2 * math.pi * k / 11 + rng.uniform(-0.2, 0.2)
        base = pp + Vector((math.cos(a) * 0.05, math.sin(a) * 0.05, 0.34))
        tip = base + Vector((math.cos(a) * 0.12, math.sin(a) * 0.12, rng.uniform(0.45, 0.75)))
        b.tube([base, base.lerp(tip, 0.5) + Vector((math.cos(a) * 0.02, math.sin(a) * 0.02, 0)), tip],
               [0.028, 0.026, 0.004], mix(srgb('#5d8a55'), srgb('#9bb56a'), rng.random() * 0.5), seg=5)
    b.build('Studio_Decor', coll)
    g.build('Studio_Glow', coll, extras={'glow': 1})
    E('Light_studio_0', coll, tuple(l0), xf=XF_S, extras={'watts': 16})
    E('Light_studio_1', coll, tuple(l1), xf=XF_S, extras={'watts': 16})
    E('Light_studio', coll, (9.3, 1.9, 2.4), extras={'watts': 22})
    E('Light_studio_front', coll, (9.6, 3.6, 2.3), extras={'watts': 12})


# ---------------------------------------------------------------------------------------------------- the apothecary

CAB_Y = 4.25
MCAB = Matrix(((0, 0, 1, -XI), (1, 0, 0, CAB_Y), (0, 1, 0, 0), (0, 0, 0, 1)))   # (u along the wall, v up, d out)

BOTTLE_SHAPES = {
    'round flacon': (14, [(0, 0), (0.028, 0), (0.044, 0.015), (0.05, 0.04), (0.046, 0.066), (0.03, 0.084), (0.011, 0.092),
                          (0.011, 0.11), (0, 0.11)], 'ball'),
    'tall column': (8, [(0, 0), (0.027, 0), (0.029, 0.008), (0.029, 0.13), (0.021, 0.14), (0.009, 0.146), (0.009, 0.16),
                        (0, 0.16)], 'tall'),
    'square bottle': (4, [(0, 0), (0.05, 0), (0.054, 0.006), (0.054, 0.085), (0.046, 0.093), (0.013, 0.097), (0.013, 0.107),
                          (0, 0.107)], 'square'),
    'tiered bottle': (12, [(0, 0), (0.05, 0), (0.05, 0.03), (0.04, 0.032), (0.04, 0.06), (0.03, 0.062), (0.03, 0.085),
                           (0.012, 0.09), (0.012, 0.1), (0, 0.1)], 'ball'),
    'teardrop atomiser': (14, [(0, 0), (0.022, 0), (0.04, 0.018), (0.046, 0.04), (0.04, 0.068), (0.022, 0.092),
                               (0.009, 0.103), (0.009, 0.116), (0, 0.116)], 'atomiser'),
    'flat flask': (14, [(0, 0), (0.035, 0), (0.05, 0.02), (0.052, 0.06), (0.045, 0.09), (0.014, 0.105), (0.011, 0.118),
                        (0, 0.118)], 'cork'),
}


def bottle(coll, gf, slot, label, at, shape, color, scale=1.0, cap_col=BRASS):
    """One flacon (its own object, so it can be picked and shown up close) and the glow inside it."""
    b = CB(XF_A)
    seg, prof, cap = BOTTLE_SHAPES[shape]
    prof = [(r * scale, z * scale) for r, z in prof]
    flat = (1.0, 0.55) if shape == 'flat flask' else (1.0, 1.0)
    rot = R(45) if seg == 4 else 0.0
    b.lathe(tuple(at), prof, color, 'M_Plain', seg=seg, scale=flat, rot=rot)
    top = at + Vector((0, 0, prof[-1][1]))
    if cap == 'ball':
        b.cyl(tuple(top - Vector((0, 0, 0.004))), 0.016 * scale, 0.016 * scale, 0.008, cap_col, seg=10, jit=0)
        b.ico(tuple(top + Vector((0, 0, 0.018 * scale))), 0.02 * scale, cap_col, sub=2, jit=0)
    elif cap == 'tall':
        b.lathe(tuple(top), [(0, 0), (0.017 * scale, 0), (0.017 * scale, 0.045 * scale), (0.012 * scale, 0.055 * scale),
                             (0, 0.058 * scale)], cap_col, seg=8)
    elif cap == 'square':
        b.lathe(tuple(top), [(0, 0), (0.034 * scale, 0), (0.034 * scale, 0.034 * scale), (0, 0.034 * scale)], cap_col,
                seg=4, rot=R(45))
    elif cap == 'cork':
        b.cyl(tuple(top - Vector((0, 0, 0.004))), 0.012 * scale, 0.014 * scale, 0.022 * scale, srgb('#c9a27a'), seg=8, jit=0)
    else:   # the atomiser: a collar, a tube to a tasselled bulb
        b.cyl(tuple(top - Vector((0, 0, 0.006))), 0.014 * scale, 0.014 * scale, 0.016, BRASS, seg=10, jit=0)
        side = top + Vector((0, 0.03, -0.02)) * scale
        b.tube([top + Vector((0, 0, 0.006)), top + Vector((0, 0.02, 0.012)) * 1.0, side], [0.0035, 0.0035, 0.0035], INK, seg=5)
        b.ico(tuple(side + Vector((0, 0.012, -0.008)) * scale), 0.017 * scale, ROSE, sub=2, scale=(0.9, 1.0, 1.15), jit=0)
        b.cyl(tuple(side + Vector((0, 0.016, -0.05)) * scale), 0.002, 0.008 * scale, 0.026 * scale, MUSTARD, seg=6, jit=0)
    b.build(f'ScentBottle_{slot}', coll, extras={'hotspot': 'fragrances', 'bottleSlot': slot, 'bottleLabel': label})
    gf.ico(tuple(at + Vector((0, 0, prof[-1][1] * 0.45))), 0.02 * scale, mix(color, CREAM, 0.45), 'M_Glow', sub=1, jit=0)


def fragrance_cabinet(coll):
    """A tall apothecary cabinet against the back wall: a chest of 24 labelled drawers, a counter, and above it a
    glazed display in three bays on a sage-teal back, lit on every shelf, under a dentilled cornice and crest."""
    b, g, gf = CB(XF_A), CB(XF_A), CB(XF_A)
    M = MCAB
    hw, dep_lo, dep_hi = 0.95, 0.46, 0.36
    rng = random.Random(26)
    # plinth, bracket feet and the drawer chest
    b.box((0, 0.045, 0.22), (2 * hw - 0.02, 0.09, 0.4), WOOD_D, 'M_Wood', jit=0, mtx=M)
    for s in (-1, 1):
        b.box((s * (hw - 0.05), 0.043, dep_lo - 0.04), (0.1, 0.086, 0.08), BEAM_D, 'M_Wood', bevel=0.012, mtx=M)
    b.box((0, 0.475, dep_lo / 2), (2 * hw, 0.77, dep_lo), WOOD, 'M_Wood', bevel=0.006, jit=0.01, mtx=M)
    cols, rows = 6, 4
    dw = (2 * hw - 0.08 - (cols - 1) * 0.012) / cols
    dh = (0.77 - 0.06 - (rows - 1) * 0.012) / rows
    for r_ in range(rows):
        for c_ in range(cols):
            u = -hw + 0.04 + dw / 2 + c_ * (dw + 0.012)
            v = 0.09 + 0.03 + dh / 2 + r_ * (dh + 0.012)
            b.box((u, v, dep_lo + 0.009), (dw, dh, 0.018), mix(WOOD_L, WOOD, rng.random() * 0.5), 'M_Wood', bevel=0.004,
                  jit=0.02, mtx=M)
            b.box((u, v + 0.045, dep_lo + 0.0195), (0.075, 0.034, 0.004), BRASS, jit=0, mtx=M)
            b.box((u, v + 0.045, dep_lo + 0.0235), (0.06, 0.022, 0.002), CREAM, jit=0.03, mtx=M)
            b.ico(tuple(M @ Vector((u, v - 0.02, dep_lo + 0.03))), 0.013, BRASS, sub=1, jit=0)
    b.box((0, 0.88, 0.25), (2 * hw + 0.06, 0.04, dep_lo + 0.06), WOOD_L, 'M_Wood', bevel=0.008, jit=0.01, mtx=M)
    # the display: back, sides, dividers, shelves, top
    v0, v1 = 0.9, 2.16
    vm = (v0 + v1) / 2
    b.box((0, vm, 0.012), (2 * hw - 0.012, v1 - v0, 0.024), srgb('#5e8582'), jit=0.02, mtx=M)
    for u in (-hw + 0.015, hw - 0.015):
        b.box((u, vm, dep_hi / 2), (0.03, v1 - v0, dep_hi), WOOD, 'M_Wood', jit=0.01, mtx=M)
    for u in (-0.32, 0.32):
        b.box((u, vm, dep_hi / 2), (0.024, v1 - v0, dep_hi - 0.02), WOOD, 'M_Wood', jit=0.01, mtx=M)
    for v in (1.3, 1.7):
        b.box((0, v - 0.0125, dep_hi / 2), (2 * hw - 0.06, 0.025, dep_hi - 0.03), WOOD, 'M_Wood', jit=0.01, mtx=M)
        b.box((0, v - 0.029, dep_hi - 0.012), (2 * hw - 0.06, 0.05, 0.008), BRASS, jit=0, mtx=M)
    b.box((0, v1 + 0.015, dep_hi / 2 + 0.005), (2 * hw, 0.03, dep_hi + 0.01), WOOD, 'M_Wood', jit=0.01, mtx=M)
    # fluted pilasters on the uprights, with capitals and bases
    for u in (-hw + 0.015, -0.32, 0.32, hw - 0.015):
        base = M @ Vector((u, v0 + 0.03, dep_hi + 0.018))
        b.cyl(tuple(base), 0.022, 0.022, v1 - v0 - 0.08, WOOD_L, 'M_Wood', seg=12, jit=0)
        b.box((u, v0 + 0.02, dep_hi + 0.012), (0.07, 0.04, 0.05), WOOD_D, 'M_Wood', bevel=0.004, mtx=M)
        b.box((u, v1 - 0.03, dep_hi + 0.012), (0.07, 0.05, 0.05), WOOD_D, 'M_Wood', bevel=0.004, mtx=M)
    # cornice, dentils, crest and finials
    b.box((0, v1 + 0.06, 0.2), (2 * hw + 0.1, 0.06, 0.42), WOOD_D, 'M_Wood', bevel=0.008, mtx=M)
    b.box((0, v1 + 0.105, 0.21), (2 * hw + 0.16, 0.03, 0.46), WOOD, 'M_Wood', bevel=0.006, mtx=M)
    u = -hw - 0.02
    while u < hw + 0.03:
        b.box((u, v1 + 0.018, 0.375), (0.026, 0.024, 0.03), WOOD_L, 'M_Wood', jit=0.02, mtx=M)
        u += 0.055
    crest = [(-0.36, 0), (0.36, 0), *arc(0, 0, 0.36, 0, math.pi, 16)[1:-1]]
    b.extrude(crest, 0.04, WOOD_D, 'M_Wood', frame=M @ Matrix.Translation((0, v1 + 0.12, 0.3)) @ Matrix.Rotation(0, 4, 'X'),
              jit=0.01)
    Mr = M @ Matrix.Translation((0, v1 + 0.24, 0.345))
    b.ring(0.1, 0.06, 0.012, BRASS, seg=20, frame=Mr)
    b.ico(tuple(M @ Vector((0, v1 + 0.24, 0.355))), 0.035, BRASS, sub=2, scale=(1, 1, 0.6))
    for s in (-1, 1):
        b.lathe(tuple(M @ Vector((s * (hw + 0.02), v1 + 0.12, 0.38))),
                [(0, 0), (0.03, 0), (0.035, 0.03), (0.02, 0.05), (0.03, 0.08), (0.012, 0.11), (0, 0.12)], BRASS, seg=10)
    b.box((0, v1 - 0.03, dep_hi - 0.012), (2 * hw - 0.06, 0.06, 0.016), WOOD, 'M_Wood', jit=0.01, mtx=M)   # valance
    # light along each tier, tucked behind the shelf lips and the valance
    for k, v in enumerate((v1 - 0.01, 1.7 - 0.025, 1.3 - 0.025)):
        g.box((0, v - 0.012, dep_hi - 0.045), (2 * hw - 0.08, 0.01, 0.02), srgb('#ffe2a8'), 'M_Glow', jit=0, mtx=M)
        for j, u in enumerate((-0.62, 0.0, 0.62)):    # three small lamps a tier, so no bay gets a hot spot
            E(f'Light_closet_{k}_{j}', coll, tuple(M @ Vector((u, v - 0.1, 0.26))), xf=XF_A, extras={'watts': 2.4})
    # fifteen flacons: five on each tier, the middle bay's the biggest
    tiers = (('top', 1.7), ('middle', 1.3), ('bottom', v0))
    places = ((-0.75, 1.12), (-0.5, 1.18), (0.0, 1.5), (0.5, 1.18), (0.75, 1.12))
    shapes = list(BOTTLE_SHAPES)
    n = 0
    for tier, v in tiers:
        for k, (u, sc) in enumerate(places):
            shape = shapes[(n * 5 + 1) % len(shapes)]
            color = GLASS[(n * 3 + 2) % len(GLASS)]
            cap = (BRASS, INK, srgb('#efe6d6'), BRASS, WOOD_D)[(n + k) % 5]
            slot = f'{tier}-{k + 1}'
            label = f'{tier.capitalize()} shelf · {shape}'
            bottle(coll, gf, slot, label, M @ Vector((u, v, 0.17)), shape, color, scale=sc, cap_col=cap)
            n += 1
    b.build('FragranceCabinet', coll, extras={'hotspot': 'fragrances'})
    g.build('Fragrance_Glow', coll, extras={'hotspot': 'fragrances', 'glow': 1})
    gf.build('FragranceBottle_Glow', coll, extras={'hotspot': 'fragrances', 'glow': 1})
    # two glazed doors over the display, hinged at its outer edges; panes between glazing bars
    for hinge, sgn, name in ((hw - 0.03, -1, 'ClosetDoor_L'), (-hw + 0.03, 1, 'ClosetDoor_R')):
        d = CB(XF_A)
        wid = hw - 0.03
        uc = hinge + sgn * wid / 2
        dz = dep_hi + 0.06
        for uu in (hinge + sgn * 0.02, hinge + sgn * (wid - 0.019)):
            d.box((uu, vm, dz), (0.035, v1 - v0 - 0.01, 0.024), WOOD, 'M_Wood', jit=0.01, mtx=M)
        for v in (v0 + 0.031, v1 - 0.036):
            d.box((uc, v, dz), (wid - 0.04, 0.048, 0.016), WOOD, 'M_Wood', jit=0.01, mtx=M)
        for v in (1.3 - 0.0125, 1.7 - 0.0125):
            d.box((uc, v, dz), (wid - 0.04, 0.02, 0.012), WOOD_D, 'M_Wood', jit=0, mtx=M)
        d.box((uc, vm, dz + 0.005), (0.016, v1 - v0 - 0.06, 0.018), WOOD_D, 'M_Wood', jit=0, mtx=M)
        d.ico(tuple(M @ Vector((hinge + sgn * (wid - 0.05), 1.5, dz + 0.025))), 0.014, BRASS, sub=1, jit=0)
        for v in (v0 + 0.15, v1 - 0.15):
            d.box((hinge + sgn * 0.002, v, dz), (0.012, 0.08, 0.03), BRASS, jit=0, mtx=M)
        hp = M @ Vector((hinge, 0, dz))
        d.build(name, coll, origin=(hp.x, hp.y, 0), extras={'hotspot': 'fragrances', 'hinge': 1})
    return XF_A @ M @ Vector((0, 1.45, 0.2))


def perfume_table(coll):
    """The perfumer's table in the middle of the apothecary: a tiered organ of little vials, a brass scale, a
    mortar, a notebook, blotter strips and a candle; a stool on the room's side."""
    b, g = CB(XF_A), CB(XF_A)
    rng = random.Random(19)
    tx, ty, tw, td, th = 0.5, 4.25, 1.2, 0.66, 0.78
    b.box((tx, ty, th - 0.02), (td, tw, 0.04), WOOD, 'M_Wood', bevel=0.008, jit=0.01)
    b.box((tx, ty, th - 0.09), (td - 0.08, tw - 0.08, 0.1), WOOD_D, 'M_Wood', jit=0.01)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.lathe((tx + sx * (td / 2 - 0.06), ty + sy * (tw / 2 - 0.06), 0),
                    [(0, 0), (0.03, 0), (0.024, 0.06), (0.034, 0.14), (0.02, 0.3), (0.028, 0.5), (0.022, 0.68), (0, 0.68)],
                    WOOD_D, 'M_Wood', seg=8)
    # the organ: three tiers stepping up toward the back, vials on each
    for k in range(3):
        x0 = tx - 0.04 - k * 0.085
        h = 0.03 + k * 0.055
        b.box((x0, ty, th + h / 2), (0.085, 1.02, h), WOOD_L if k % 2 else WOOD, 'M_Wood', bevel=0.004, jit=0.01)
        for j in range(11):
            y = ty - 0.45 + j * 0.09
            c = GLASS[(j * 3 + k * 5) % len(GLASS)]
            p = Vector((x0, y, th + h))
            b.lathe(tuple(p), [(0, 0), (0.013, 0), (0.014, 0.04), (0.006, 0.048), (0.006, 0.056), (0, 0.056)], c, seg=8)
            b.cyl(tuple(p + Vector((0, 0, 0.05))), 0.008, 0.008, 0.014, (INK, BRASS, WOOD_D)[(j + k) % 3], seg=6, jit=0)
    # a brass scale
    sc = Vector((tx + 0.14, ty - 0.38, th))
    b.cyl(tuple(sc), 0.06, 0.07, 0.02, BRASS, seg=12, jit=0)
    b.cyl(tuple(sc), 0.008, 0.008, 0.22, BRASS, seg=6, jit=0)
    b.beam(sc + Vector((0, -0.13, 0.22)), sc + Vector((0, 0.13, 0.22)), 0.008, 0.008, BRASS, jit=0)
    for s in (-1, 1):
        p = sc + Vector((0, s * 0.13, 0.22))
        b.beam(p, p + Vector((0, 0, -0.12)), 0.003, 0.003, BRASS, jit=0)
        b.lathe(tuple(p + Vector((0, 0, -0.13))), [(0, 0), (0.05, 0.02), (0.05, 0.024), (0, 0.006)], BRASS, seg=12)
    # a mortar and pestle
    mo = Vector((tx + 0.18, ty + 0.41, th))
    b.lathe(tuple(mo), [(0, 0), (0.05, 0), (0.065, 0.04), (0.06, 0.08), (0.05, 0.08), (0.05, 0.03), (0, 0.025)], STONE_D,
            'M_Stone', seg=14)
    b.cyl((0, 0, 0), 0.012, 0.016, 0.15, STONE, 'M_Stone', seg=8, jit=0,
          mtx=Matrix.Translation(mo + Vector((0.0, 0.0, 0.03))) @ Matrix.Rotation(R(28), 4, 'X'))
    # an open notebook and a pencil
    nb = Matrix.Translation((tx + 0.18, ty - 0.02, th)) @ Matrix.Rotation(R(-8), 4, 'Z')
    b.box((0, 0, 0.004), (0.22, 0.32, 0.008), RUST, jit=0, mtx=nb)
    for s in (-1, 1):
        b.box((0, s * 0.075, 0.011), (0.2, 0.145, 0.006), CREAM, rot=0, jit=0,
              mtx=nb @ Matrix.Rotation(R(-4 * s), 4, 'X'))
        for k in range(5):
            b.box((-0.06 + k * 0.03, s * 0.075, 0.0155), (0.004, 0.11, 0.003), srgb('#b9b0a2'), jit=0,
                  mtx=nb @ Matrix.Rotation(R(-4 * s), 4, 'X'))
    b.cyl((0, 0, 0), 0.004, 0.004, 0.16, MUSTARD, seg=6, jit=0,
          mtx=nb @ Matrix.Translation((0.09, -0.06, 0.012)) @ Matrix.Rotation(R(90), 4, 'X') @ Matrix.Rotation(R(20), 4, 'Y'))
    # blotter strips in a cup, a candle in a dish
    bc = Vector((tx + 0.08, ty + 0.25, th))
    b.cyl(tuple(bc), 0.03, 0.035, 0.07, TEAL, seg=10)
    for k in range(7):
        a = 2 * math.pi * k / 7
        b.box(tuple(bc + Vector((math.cos(a) * 0.01, math.sin(a) * 0.01, 0.12))), (0.006, 0.012, 0.13), CREAM,
              rot=a, jit=0)
    cd = Vector((tx + 0.26, ty + 0.2, th))
    b.cyl(tuple(cd), 0.05, 0.055, 0.012, BRASS, seg=12, jit=0)
    b.cyl(tuple(cd + Vector((0, 0, 0.012))), 0.022, 0.022, 0.1, CREAM, seg=10)
    g.ico(tuple(cd + Vector((0, 0, 0.13))), 0.014, srgb('#ffd27a'), 'M_Glow', sub=1, scale=(1, 1, 1.7), jit=0)
    # the stool
    sp = Vector((tx + 0.6, ty - 0.05, 0))
    b.cyl(tuple(sp + Vector((0, 0, 0.47))), 0.17, 0.16, 0.05, LEATHER, seg=16)
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.3
        b.beam(sp + Vector((math.cos(a) * 0.11, math.sin(a) * 0.11, 0.47)),
               sp + Vector((math.cos(a) * 0.2, math.sin(a) * 0.2, 0.0)), 0.03, 0.03, WOOD_D, 'M_Wood')
    b.ring(0.15, 0.13, 0.02, WOOD_D, seg=12, frame=Matrix.Translation(sp + Vector((0, 0, 0.18))))
    b.build('PerfumeTable', coll)
    g.build('PerfumeTable_Glow', coll, extras={'glow': 1})
    E('Light_perfume_candle', coll, tuple(cd + Vector((0, 0, 0.18))), xf=XF_A, extras={'watts': 4})
    # the rug under it: a rust field in a cream border, a teal ground, a medallion, fringes
    r = CB(XF_A)
    rx0, rx1, ry0, ry1 = -0.4, 1.5, 3.28, 5.22
    cx, cy = (rx0 + rx1) / 2, (ry0 + ry1) / 2
    bands = ((RUST, 0.0, 0.07), (CREAM, 0.07, 0.11), (TEAL, 0.11, 0.2))
    th = 0.01
    for c, a, e in bands:      # a frame between insets a and e, as four strips that meet without overlapping
        x0, x1, y0, y1 = rx0 + a, rx1 - a, ry0 + a, ry1 - a
        for (bx0, bx1, by0, by1) in ((x0, x1, y0, y0 + e - a), (x0, x1, y1 - (e - a), y1),
                                     (x0, x0 + e - a, y0 + e - a, y1 - (e - a)), (x1 - (e - a), x1, y0 + e - a, y1 - (e - a))):
            r.box(((bx0 + bx1) / 2, (by0 + by1) / 2, th / 2), (bx1 - bx0, by1 - by0, th), c, jit=0.0)
    r.box((cx, cy, th / 2), (rx1 - rx0 - 0.4, ry1 - ry0 - 0.4, th), RUST, jit=0.0)
    for k, (c, s) in enumerate(((CREAM, 0.42), (MUSTARD, 0.3), (ROSE, 0.16))):
        r.box((cx, cy, th + 0.002 + k * 0.004), (s, s * 1.15, 0.004), c, rot=R(45), jit=0)
    for y in (ry0 - 0.03, ry1 + 0.03):
        for k in range(18):
            r.box((rx0 + 0.05 + k * (rx1 - rx0 - 0.1) / 17, y, 0.003), (0.012, 0.06, 0.006), CREAM, jit=0.02)
    r.build('Rug_Apothecary', coll)
    return XF_A @ Vector((tx, ty, th + 0.1))




def barrels(coll):
    """Two oak barrels at the wing's open end (staves, iron hoops), a little cask on the big one, bottles on the
    small one."""
    b = CB()
    st = (srgb('#a8774f'), srgb('#96693f'))
    big, small = (3.72, 11.1), (4.12, 10.42)
    for (x, y), rm, h in ((big, 0.3, 0.8), (small, 0.22, 0.6)):
        re = rm * 0.84
        prof = [(0, 0), (re, 0)] + [(re + (rm - re) * math.sin(math.pi * k / 8), h * k / 8) for k in range(1, 8)] + \
            [(re, h), (re - 0.02, h), (re - 0.02, h - 0.02), (0, h - 0.02)]
        b.lathe((x, y, 0), prof, st[0], 'M_Wood', seg=18, stripes=st)
        for hz in (0.1, 0.25, h - 0.25, h - 0.1):
            rr = re + (rm - re) * math.sin(math.pi * hz / h) + 0.006
            b.ring(rr, rr - 0.012, 0.035, IRON, seg=18, frame=Matrix.Translation((x, y, hz - 0.0175)))
        if rm > 0.25:
            b.cyl((x + re * 0.4, y, h - 0.02), 0.025, 0.025, 0.012, WOOD_D, 'M_Wood', seg=8, jit=0)
    # a cask on a cradle on the big barrel
    Mk = Matrix.Translation((big[0], big[1], 0.78 + 0.16)) @ Matrix.Rotation(R(90), 4, 'Z') @ Matrix.Rotation(R(90), 4, 'X')
    for s in (-1, 1):
        b.box((0, -0.14, s * 0.1), (0.3, 0.05, 0.04), WOOD_D, 'M_Wood', mtx=Mk)
    prof = [(0, -0.17), (0.12, -0.17)] + [(0.12 + 0.03 * math.sin(math.pi * k / 6), -0.17 + 0.34 * k / 6) for k in range(1, 6)] + \
        [(0.12, 0.17), (0, 0.17)]
    b.lathe((0, 0, 0), prof, st[1], 'M_Wood', seg=14, mtx=Mk, stripes=st)
    for hz in (-0.12, 0.12):
        b.ring(0.137, 0.127, 0.025, IRON, seg=14, frame=Mk @ Matrix.Translation((0, 0, hz - 0.0125)))
    b.cyl((0, 0, 0), 0.012, 0.012, 0.06, BRASS, seg=8, jit=0, mtx=Mk @ Matrix.Translation((0, 0, 0.17)))
    # bottles on the small barrel
    for k, (dx, dy, c) in enumerate(((-0.06, -0.04, srgb('#4f7a5a')), (0.06, 0.02, srgb('#7a4a3f')), (0.0, 0.08, srgb('#4f7a5a')))):
        p = Vector((small[0] + dx, small[1] + dy, 0.58))
        b.lathe(tuple(p), [(0, 0), (0.035, 0), (0.036, 0.16), (0.014, 0.22), (0.013, 0.28), (0, 0.28)], c, seg=10)
        b.cyl(tuple(p + Vector((0, 0, 0.27))), 0.014, 0.014, 0.02, srgb('#c9a27a'), seg=8, jit=0)
    b.build('Barrels', coll)


def gramophone(coll):
    """A gramophone on a little teal cabinet: the record player (task 38). Modelled against the old apothecary's end
    wall; XF_G stands it against wall R by the threshold."""
    b = CB(XF_G)
    x0, x1, dep, hgt = 0.3, 0.9, 0.42, 0.62
    xc, yc = (x0 + x1) / 2, A1 - dep / 2 - 0.04
    b.box((xc, yc, hgt / 2 + 0.06), (x1 - x0, dep, hgt - 0.08), TEAL, 'M_Wood', bevel=0.012, jit=0.02)
    b.box((xc, yc - 0.005, hgt + 0.035), (x1 - x0 + 0.04, dep + 0.04, 0.03), WOOD, 'M_Wood', jit=0.02)
    for s in (-1, 1):
        b.box((xc + s * (x1 - x0) / 4, yc - dep / 2 - 0.004, hgt / 2 + 0.06), ((x1 - x0) / 2 - 0.05, 0.012, hgt - 0.2),
              mix(TEAL, CREAM, 0.15), 'M_Wood', jit=0)
        b.cyl((0, 0, 0), 0.014, 0.014, 0.02, BRASS, seg=6,
              mtx=Matrix.Translation((xc + s * 0.05, yc - dep / 2 - 0.01, hgt / 2 + 0.06)) @ Matrix.Rotation(R(90), 4, 'X'))
    for sy in (-1, 1):
        for sx in (-1, 1):
            b.cyl((xc + sx * ((x1 - x0) / 2 - 0.04), yc + sy * (dep / 2 - 0.04), 0), 0.018, 0.012, 0.1, WOOD_D, 'M_Wood', seg=6)
    top = hgt + 0.05
    gc = Vector((xc, yc + 0.02, top))
    b.box(tuple(gc + Vector((0, 0, 0.055))), (0.34, 0.34, 0.11), srgb('#a46b4c'), 'M_Wood', bevel=0.012, jit=0)
    b.box(tuple(gc + Vector((0, 0, 0.115))), (0.36, 0.36, 0.012), WOOD_D, 'M_Wood', bevel=0.004, jit=0)
    b.cyl((0, 0, 0), 0.01, 0.01, 0.1, BRASS, seg=8, jit=0,
          mtx=Matrix.Translation(gc + Vector((0.17, 0.0, 0.06))) @ Matrix.Rotation(R(90), 4, 'Y'))
    b.box(tuple(gc + Vector((0.27, 0.0, 0.035))), (0.012, 0.012, 0.06), BRASS, jit=0)
    rec = CB(XF_G)
    rc = gc + Vector((0, -0.02, 0.121))
    rec.cyl(tuple(rc), 0.14, 0.14, 0.012, INK, seg=32, jit=0)
    rec.cyl(tuple(rc + Vector((0, 0, 0.012))), 0.13, 0.13, 0.004, srgb('#26232c'), seg=32, jit=0)
    rec.cyl(tuple(rc + Vector((0, 0, 0.016))), 0.045, 0.045, 0.004, srgb('#e46f62'), seg=20, jit=0)
    rec.box(tuple(rc + Vector((0.025, 0, 0.021))), (0.03, 0.008, 0.004), CREAM, jit=0)
    rec.cyl(tuple(rc + Vector((0, 0, 0.016))), 0.006, 0.006, 0.02, srgb('#c9cdd6'), seg=6, jit=0)
    rec.build('Record', coll, origin=tuple(rc), extras={'hotspot': 'records', 'spin': 3.49})
    # the tone arm and the horn, curling up from the back corner and opening toward the room
    base = gc + Vector((0.12, 0.12, 0.12))
    b.cyl(tuple(base), 0.025, 0.025, 0.05, BRASS, seg=10, jit=0)
    neck = [base + Vector((0, 0, 0.04)), base + Vector((0, 0.02, 0.14)), base + Vector((-0.04, 0.0, 0.24)),
            base + Vector((-0.1, -0.08, 0.3))]
    b.tube(neck, [0.016, 0.02, 0.026, 0.034], BRASS, seg=12, cap=False)
    b.tube([base + Vector((0, 0, 0.05)), base + Vector((-0.06, -0.1, 0.06)), rc + Vector((0.06, -0.05, 0.03))],
           [0.008, 0.007, 0.006], BRASS, seg=8)
    bell = [(0.034, 0), (0.05, 0.05), (0.08, 0.11), (0.13, 0.16), (0.2, 0.19), (0.205, 0.2), (0.195, 0.2), (0.125, 0.17),
            (0.075, 0.12), (0.045, 0.06), (0.026, 0.0)]
    d = (Vector((-0.5, -1.0, 0.65))).normalized()
    Mh = Matrix.Translation(neck[-1]) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    b.lathe((0, 0, 0), bell, ROSE, seg=18, mtx=Mh)
    b.lathe((0, 0, 0.001), [(0.19, 0.198), (0.2, 0.2)], BRASS, seg=18, mtx=Mh)
    # records in a crate on the floor in front of it, toward the threshold
    cr = Vector((0.48, A1 - 0.85, 0))
    b.box(tuple(cr + Vector((0, 0, 0.14))), (0.36, 0.36, 0.28), WOOD_L, 'M_Wood', jit=0.02)
    for k in range(9):
        b.box(tuple(cr + Vector((-0.14 + k * 0.035, 0, 0.27))), (0.012, 0.31, 0.31), RNG.choice(BOOKS), rot=0, jit=0.03)
    b.build('RecordPlayer', coll, extras={'hotspot': 'records'})
    return XF_G @ (gc + Vector((0, 0, 0.2)))


def herbs(coll):
    """Bundles of herbs and flowers drying head-down from the tie beam over the apothecary's threshold, and a
    lantern hanging among them."""
    b, g = CB(), CB()
    rng = random.Random(33)
    y, z = YA + 0.16, 2.74          # a pole on iron hangers, just inside the apothecary, under the beam
    b.cyl((0, 0, 0), 0.02, 0.02, 2.6, BEAM_D, 'M_Wood', seg=10, jit=0,
          mtx=Matrix.Translation((0.35, y, z)) @ Matrix.Rotation(R(90), 4, 'Y'))
    for x in (0.55, 1.65, 2.75):
        b.beam(Vector((x, YA + 0.06, 2.81)), Vector((x, y, z + 0.02)), 0.016, 0.016, IRON, jit=0)
    flowers = (srgb('#a594cf'), ROSE, SAGE, srgb('#e9c46a'), srgb('#8fb3a4'), srgb('#d98b5f'))
    for k, x in enumerate([0.5 + 0.24 * i for i in range(11)]):
        if abs(x - 1.7) < 0.13:
            continue
        top = Vector((x, y, z - 0.02))
        b.beam(top, top - Vector((0, 0, 0.06)), 0.006, 0.006, PAL['rope'], jit=0)
        knot = top - Vector((0, 0, 0.07))
        b.cyl(tuple(knot - Vector((0, 0, 0.02))), 0.018, 0.018, 0.03, PAL['rope'], seg=8, jit=0)
        c = flowers[k % len(flowers)]
        ln = rng.uniform(0.2, 0.3)
        for j in range(7):
            a = 2 * math.pi * j / 7 + rng.uniform(-0.2, 0.2)
            spread = rng.uniform(0.04, 0.07)
            end = knot + Vector((math.cos(a) * spread * 0.6, math.sin(a) * spread, -ln * rng.uniform(0.85, 1.05)))
            b.tube([knot, knot.lerp(end, 0.5) + Vector((0, 0, 0.01)), end], [0.004, 0.0035, 0.003], LEAF_D, seg=4)
            for t in (0.7, 0.85, 1.0):
                b.ico(tuple(knot.lerp(end, t)), rng.uniform(0.016, 0.024), mix(c, CREAM, rng.random() * 0.25), sub=1,
                      scale=(1, 1, 1.3), jit=0.05)
    c = lantern(b, g, Vector((1.7, y, z - 0.03)))
    b.build('Herbs', coll)
    g.build('Herbs_Glow', coll, extras={'glow': 1})
    E('Light_apothecary_lantern', coll, tuple(c), extras={'watts': 16})


def apothecary_decor(coll):
    """A window bench under the arched window, a sconce beside it, a potted lemon tree by the threshold, lavender on
    the sill."""
    b, g = CB(), CB()
    rng = random.Random(4)
    F = WALL_R
    o = WIN_APO
    # the window bench, clear of the wainscot
    u0, u1, dep, off = o['u'] - 0.44, min(o['u'] + 0.44, L - 0.14), 0.42, 0.045
    uc = (u0 + u1) / 2
    b.box((off + dep / 2, uc, 0.21), (dep, u1 - u0, 0.42), WOOD_L, 'M_Wood', bevel=0.01, jit=0.02)
    for k in range(2):
        y = u0 + (k + 0.5) * (u1 - u0) / 2
        b.box((off + dep + 0.006, y, 0.21), (0.012, (u1 - u0) / 2 - 0.08, 0.28), WOOD, 'M_Wood', jit=0.02)
    b.box((off + dep / 2, uc, 0.47), (dep - 0.02, u1 - u0 - 0.02, 0.1), ROSE, bevel=0.04, jit=0.02)
    for y, c, s in ((u0 + 0.16, SAGE, 0.86), (u1 - 0.24, MUSTARD, 0.72)):
        b.box((off + 0.12, y, 0.64), (0.12 * s, 0.32 * s, 0.26 * s), c, bevel=0.05, rot=R(rng.uniform(-10, 10)), jit=0.02)
    # a sconce on the wall between the post and the window
    fl = sconce(b, g, F, 10.42, 1.82)
    # a lemon tree in a big pot toward the front
    pc = Vector((3.85, 7.62, 0))
    k_ = 0.85
    b.lathe(tuple(pc), [(0, 0), (0.17 * k_, 0), (0.22 * k_, 0.3), (0.245 * k_, 0.32), (0.245 * k_, 0.36), (0.21 * k_, 0.36),
                        (0.2 * k_, 0.33), (0, 0.33)], srgb('#d9d0c2'), 'M_Roof', seg=16)
    b.cyl(tuple(pc + Vector((0, 0, 0.325))), 0.2 * k_ - 0.004, 0.2 * k_ - 0.004, 0.015, srgb('#6e5340'), seg=16, jit=0)
    trunk = [pc + Vector((0, 0, 0.32)), pc + Vector((0.03, 0.0, 0.7)), pc + Vector((-0.02, 0.02, 1.0))]
    b.tube(trunk, [0.026, 0.022, 0.018], PAL['bark'], seg=7)
    crown = pc + Vector((0, 0, 1.12))
    for k in range(16):
        a = rng.uniform(0, 2 * math.pi)
        e = rng.uniform(-0.5, 0.9)
        q = crown + Vector((math.cos(a) * math.cos(e) * 0.26, math.sin(a) * math.cos(e) * 0.26, math.sin(e) * 0.2))
        b.ico(tuple(q), rng.uniform(0.08, 0.11), mix(LEAF, LEAF_D, rng.random()), sub=1, scale=(1.2, 1.0, 0.7),
              noise_amt=0.12, jit=0.05)
    for k in range(7):
        a = rng.uniform(0, 2 * math.pi)
        q = crown + Vector((math.cos(a) * 0.29, math.sin(a) * 0.29, rng.uniform(-0.13, 0.1)))
        b.ico(tuple(q), 0.032, srgb('#f2cf4a'), sub=2, scale=(1, 1, 1.15), jit=0.04)
    # pots of lavender on the arched window's deep sill
    for k, u in enumerate((o['u'] - 0.2, o['u'] + 0.2)):
        p = Vector((0.06, u, o['v0'] - 0.01))
        b.cyl(tuple(p), 0.045, 0.055, 0.09, (POT, CREAM)[k], 'M_Roof', seg=10)
        for j in range(9):
            a = 2 * math.pi * j / 9
            tip = p + Vector((math.cos(a) * 0.04, math.sin(a) * 0.04, 0.2 + rng.uniform(0, 0.06)))
            b.tube([p + Vector((0, 0, 0.08)), tip], [0.004, 0.003], LEAF_D, seg=4)
            b.ico(tuple(tip), 0.016, srgb('#a594cf'), sub=1, scale=(1, 1, 2.0), jit=0.05)
    # a little round side table by the bench with a stack of books and a cup
    st = Vector((0.72, 10.32, 0))
    b.cyl(tuple(st + Vector((0, 0, 0.5))), 0.2, 0.2, 0.03, WOOD, 'M_Wood', seg=18)
    b.lathe(tuple(st), [(0, 0), (0.12, 0), (0.12, 0.02), (0.03, 0.05), (0.025, 0.25), (0.035, 0.4), (0.02, 0.5),
                        (0, 0.5)], WOOD_D, 'M_Wood', seg=10)
    for j in range(3):
        b.box(tuple(st + Vector((-0.03, 0.02, 0.53 + 0.016 + j * 0.032))), (0.2 - j * 0.02, 0.14, 0.03), BOOKS[j * 2 + 3],
              rot=R(15 + j * 12), jit=0.02)
    cup = st + Vector((0.1, -0.08, 0.53))
    b.lathe(tuple(cup), [(0, 0), (0.03, 0), (0.038, 0.06), (0.033, 0.06), (0.026, 0.008), (0, 0.008)], ROSE, seg=12)
    b.build('Apothecary_Decor', coll)
    g.build('Apothecary_Glow', coll, extras={'glow': 1})
    E('Light_apothecary_sconce', coll, tuple(fl), extras={'watts': 12})
    E('Light_apothecary', coll, (1.9, 9.1, 2.4), extras={'watts': 18})
    E('Light_apothecary_front', coll, (2.9, 10.2, 2.3), extras={'watts': 10})


def build_wings(coll):
    """The studio and the apothecary. Returns the points the views and close-ups look at."""
    lift_c = lifting(coll)
    studio_decor(coll)
    closet_c = fragrance_cabinet(coll)
    perfume_table(coll)
    barrels(coll)
    herbs(coll)
    player_c = gramophone(coll)
    apothecary_decor(coll)
    return dict(lifting=lift_c, fragrances=closet_c, records=player_c)
