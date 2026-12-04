"""Small, close-up details for the clickable mailbox, studio and arcade props.

All coordinates are in each prop's existing local frame. These helpers only
append geometry to the supplied builders, so they do not affect hotspot or
texture-slot transforms.
"""
import math

from mathutils import Matrix, Vector

from .util import PAL, mix, srgb


def mailbox_details(b, M):
    """An arched enamel mailbox with a pressed door, hinges and an origami bird."""
    burgundy, enamel = srgb('#993f3c'), srgb('#ba574b')
    iron = srgb('#554a44')
    b.box((0, 0, 0.54), (0.16, 0.16, 1.32), PAL['wood_dark'], 'M_Wood', bevel=0.015, mtx=M)
    b.box((0, 0, 1.175), (0.81, 0.58, 0.075), PAL['wood'], 'M_Wood', bevel=0.014, mtx=M)
    for side in (-1, 1):
        b.beam((0.02 * side, 0, 0.88), (0.29 * side, 0, 1.15), 0.066, 0.07,
               PAL['wood_dark'], 'M_Wood', mtx=M)
    F = M @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')
    outline = [(-0.29, 1.212), (0.29, 1.212)] + [
        (0.29 * math.cos(a), 1.491 + 0.254 * math.sin(a))
        for a in (i * math.pi / 16 for i in range(17))]
    b.extrude(outline, 0.78, enamel, 'M_Plaster', frame=F @ Matrix.Translation((0, 0, -0.405)), jit=0)
    door = [(u * 0.985, 1.47 + (v - 1.47) * 0.985) for u, v in outline]
    b.extrude(door, 0.036, burgundy, 'M_Plaster',
              frame=F @ Matrix.Translation((0, 0, 0.365)), jit=0)
    trim = [(u * 0.87, 1.47 + (v - 1.47) * 0.86) for u, v in outline]
    b.extrude(trim, 0.022, enamel, 'M_Plaster', frame=F @ Matrix.Translation((0, 0, 0.394)), jit=0)
    b.box((0.422, 0, 1.465), (0.017, 0.324, 0.069), iron, bevel=0.015, mtx=M)
    b.box((0.430, 0, 1.493), (0.021, 0.345, 0.038), burgundy, bevel=0.009, mtx=M)
    # A brass envelope emblem, hinges and the flag on the camera side.
    b.box((0.42, 0, 1.338), (0.018, 0.153, 0.085), PAL['brass'], bevel=0.004, mtx=M)
    for side in (-1, 1):
        b.beam((0.433, side * 0.068, 1.368), (0.433, 0, 1.323), 0.008, 0.007, burgundy, mtx=M)
        b.box((0.414, side * 0.182, 1.242), (0.033, 0.073, 0.037),
              iron, bevel=0.007, mtx=M)
    b.beam((-0.16, -0.301, 1.363), (-0.102, -0.301, 1.886),
           0.041, 0.039, burgundy, mtx=M, bevel=0.007)
    b.box((-0.031, -0.304, 1.827), (0.18, 0.04, 0.143), PAL['brass'],
          bevel=0.012, mtx=M)
    b.ico(M @ Vector((-0.16, -0.311, 1.363)), 0.034, PAL['brass'], sub=2, jit=0)
    # Solid folded paper: both wing undersides meet the raised center fold.
    F = M @ Matrix.Translation((0.084, 0, 1.738)) @ Matrix.Rotation(-0.28, 4, 'Z')
    b.beam((0.058, 0, 0.073), (0.118, 0, 0.135), 0.043, 0.029,
           PAL['cream'], 'M_Plaster', mtx=F, jit=0)
    b.mesh([(-0.17, 0, 0.04), (-0.04, 0, -0.005), (0.095, 0, 0.048), (0, 0, 0.11),
            (-0.035, -0.18, 0.122), (-0.035, 0.18, 0.125), (0.12, 0, 0.18),
            (0.19, 0, 0.157), (0.11, -0.018, 0.112), (0.11, 0.022, 0.114)],
           [(0, 1, 4), (0, 4, 3), (4, 1, 2), (3, 4, 2), (0, 5, 1), (0, 3, 5),
            (5, 2, 1), (3, 2, 5), (6, 7, 8), (7, 6, 9), (8, 9, 6), (9, 8, 7)],
           PAL['cream'], 'M_Plaster', mtx=F, jit=0.02)


def studio_details(b, M):
    """Refine the music box and open journal with hardware, notation and bookmark."""
    # Music-box lid: fine edge, hinges and central winding key on top.
    for yy in (-0.31, -0.05):
        b.box((0.05, yy, 1.00), (0.295, 0.012, 0.015), PAL['wood_dark'], 'M_Wood',
              jit=0, mtx=M)
    for yy in (-0.30, -0.06):
        b.box((-0.085, yy, 0.91), (0.025, 0.035, 0.04), PAL['brass'], 'M_Wood',
              bevel=0.004, jit=0, mtx=M)
    b.cyl((0.05, -0.18, 1.015), 0.025, 0.025, 0.018, PAL['brass'], 'M_Wood',
          seg=8, jit=0, mtx=M)
    b.beam((0.05, -0.18, 1.022), (0.05, -0.12, 1.022), 0.012, 0.012,
           PAL['brass'], 'M_Wood', mtx=M, jit=0)
    # An open notebook. The top page curves up from the center crease.
    paper = PAL['paper']
    rule = mix(PAL['blue'], paper, 0.40)
    for sign in (-1, 1):
        xs = [(0.085 + sign * u, z) for u, z in ((0, 0.793), (0.052, 0.813),
                                                  (0.16, 0.817), (0.248, 0.799))]
        a, c = sorted((xs[0], xs[-1]))
        b.slab(a, c, 0.37, 0.018, PAL['red'], 'M_Wood',
               mtx=M @ Matrix.Translation((0, 0.238, -0.023)), jit=0)
        for pair in zip(xs, xs[1:]):
            a, c = sorted(pair)
            b.slab(a, c, 0.347, 0.024, paper, 'M_Plaster',
                   mtx=M @ Matrix.Translation((0, 0.238, 0)), jit=0)
        for y in (0.119, 0.157, 0.195, 0.233, 0.271, 0.309, 0.347):
            pts = [M @ Vector((x, y, z + 0.0225)) for x, z in xs[1:-1]]
            b.tube(pts, [0.0032, 0.0032], rule, 'M_Plaster', seg=4, jit=0)
    b.tube([M @ Vector((0.084, y, z)) for y, z in ((0.28, 0.816), (0.405, 0.816), (0.445, 0.785))],
           [0.010, 0.009, 0.006], PAL['red'], 'M_Wood', seg=5, jit=0)


def arcade_details(b, M):
    """Add cabinet hardware, deck labels, controls and side speaker detail."""
    # Marquee cap trim and tiny bolt heads, all clear of the animated screen slot.
    for yy in (-0.32, 0.32):
        b.ico(tuple(M @ Vector((0.405, yy, 1.60))), 0.018,
              PAL['brass'], sub=1, jit=0)
    # Control deck edge and coin return on the cabinet front (+X).
    b.box((0.56, 0.0, 0.98), (0.035, 0.64, 0.025), PAL['wood_dark'], 'M_Wood',
          bevel=0.006, jit=0, mtx=M)
    b.box((0.386, 0.0, 0.55), (0.018, 0.25, 0.12), PAL['black'], 'M_Wood',
          bevel=0.008, jit=0, mtx=M)
    b.box((0.398, 0.0, 0.57), (0.008, 0.16, 0.018), PAL['metal'], 'M_Wood',
          bevel=0.003, jit=0, mtx=M)
    b.box((0.399, 0.0, 0.53), (0.008, 0.11, 0.012), PAL['brass'], 'M_Wood',
          bevel=0.002, jit=0, mtx=M)
    # Four fitted strips frame the live screen without covering the image slot.
    for y in (-0.294, 0.294):
        b.box((0.394, y, 1.378), (0.037, 0.045, 0.448), PAL['black'],
              bevel=0.008, mtx=M)
    for z in (1.14, 1.612):
        b.box((0.390, 0, z), (0.036, 0.626, 0.039), PAL['black'],
              bevel=0.006, mtx=M)
    for y in (-0.10, 0.0, 0.10):
        b.beam((0.391, y - 0.035, 0.808), (0.391, y + 0.009, 0.883),
               0.020, 0.020, PAL['pink'], mtx=M, bevel=0.002)
    # Metal collar and rounder joystick grip.
    b.cyl((0.46, -0.15, 1.144), 0.047, 0.039, 0.022, PAL['metal'], 'M_Wood',
          seg=10, jit=0, mtx=M)
    b.ico(M @ Vector((0.46, -0.15, 1.25)), 0.056, PAL['red'], sub=2, jit=0, smooth=True)
    for side in (-1, 1):
        b.box((0.19, side * 0.455, 0.53), (0.22, 0.015, 0.25), PAL['black'],
              'M_Wood', bevel=0.010, jit=0, mtx=M)
        for zz in (0.46, 0.505, 0.55, 0.595):
            b.box((0.19, side * 0.466, zz), (0.148, 0.012, 0.013), PAL['metal'],
                  'M_Wood', bevel=0.002, jit=0, mtx=M)
