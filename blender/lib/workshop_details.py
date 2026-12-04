"""Close-up detail layers for the Projects workshop and windmill props.

These helpers only add geometry to existing ``Builder`` instances. They do not
build objects, so the caller retains ownership of transforms and web metadata.
"""
import math

from mathutils import Matrix

from .util import PAL, mix, srgb


def add_workshop_details(b, M, D=3.0, W=4.0):
    """Add exterior joinery, roof seams, sign and small workshop paint details."""
    # Follow the top face of the lean-to, just inside its beveled eaves.
    for i in range(7):
        y = (i - 3) * (W + 0.44) / 6
        b.beam((-D / 2 - 0.54, y, 3.437), (D / 2 + 0.65, y, 2.95),
               0.056, 0.052, PAL['teal'], 'M_Roof', mtx=M, jit=0, bevel=0.008)
    for t in (0.22, 0.48, 0.74):
        x = -D / 2 - 0.55 + (D + 1.2) * t
        z = 3.427 - 0.50 * t
        b.beam((x, -W / 2 - 0.36, z), (x, W / 2 + 0.36, z), 0.043, 0.035,
               srgb('#6c9f9c'), 'M_Roof', mtx=M, jit=0)
    # Pegged braces across the front opening, centered on the existing posts.
    for sign in (-1, 1):
        y = sign * (W / 2 - 0.06)
        b.beam((D / 2 - 0.025, y, 2.17), (D / 2 - 0.025, y - sign * 0.56, 2.73),
               0.12, 0.14, PAL['wood_dark'], 'M_Wood', mtx=M, jit=0, bevel=0.015)
        for yy, zz in ((y - sign * 0.11, 2.29), (y - sign * 0.46, 2.63)):
            b.cyl((D / 2 + 0.045, yy, zz), 0.026, 0.023, 0.015, PAL['wood_light'],
                  'M_Wood', seg=8, rot=Matrix.Rotation(math.pi / 2, 4, 'Y'), mtx=M, jit=0)
    # A painted sign overlaps the front header, with a brass inlay and a tree mark.
    x = D / 2 + 0.06
    b.box((x, 0, 2.69), (0.11, 1.31, 0.36), srgb('#527f78'), 'M_Wood',
          bevel=0.022, jit=0, mtx=M)
    for y in (-0.52, 0.52):
        b.cyl((x + 0.052, y, 2.69), 0.027, 0.024, 0.016, PAL['brass'], 'M_Wood',
              seg=8, rot=Matrix.Rotation(math.pi / 2, 4, 'Y'), mtx=M, jit=0)
        b.box((x + 0.055, y * 0.57, 2.64), (0.017, 0.19, 0.021), PAL['cream'], 'M_Wood', jit=0, mtx=M)
    sign_frame = (M @ Matrix.Translation((x + 0.053, 0, 2.64))
                  @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    b.extrude([(-0.13, 0), (0.13, 0), (0.075, 0.075), (0.094, 0.075), (0, 0.19),
               (-0.094, 0.075), (-0.075, 0.075)], 0.011, PAL['cream'], 'M_Wood',
              frame=sign_frame, jit=0)

    # Door strap hinges and chunky nail heads on the weathered side planks.
    for sy in (-W / 2 - 0.075, W / 2 + 0.075):
        for z in (0.75, 2.35):
            b.box((D / 2 - 0.18, sy, z), (0.06, 0.035, 0.30), PAL['metal'],
                  'M_Wood', bevel=0.015, jit=0.0, mtx=M)
            for dz in (-0.09, 0.09):
                b.cyl((0, 0, 0), 0.025, 0.025, 0.025, PAL['brass'], 'M_Wood',
                      seg=8, mtx=M @ Matrix.Translation((D / 2 - 0.14, sy * 1.015, z + dz)), jit=0.0)
    # A few contrasting plank ends break up the otherwise uniform shed siding.
    for sy in (-1, 1):
        for i, c in ((1, PAL['wood_light']), (4, mix(PAL['wood'], PAL['teal'], 0.16))):
            x = -D / 2 + 0.3 + i * 0.46
            b.box((x, sy * (W / 2 + 0.076), 0.48), (0.06, 0.018, 0.12), c,
                  'M_Wood', jit=0.0, mtx=M)


    # The open side frames the workbench, so the tools need readable silhouettes.
    x = -D / 2 + 0.169
    dark = srgb('#4e5c5e')
    for i in range(2):
        y = -0.83 + i * 0.405
        b.box((x + 0.018, y, 1.79), (0.070, 0.052, 0.255),
              mix(PAL['wood'], PAL['red'], 0.43 * i), 'M_Wood', bevel=0.010, mtx=M)
        b.box((x + 0.023, y + 0.027, 1.975), (0.074, 0.181, 0.074 if i else 0.112),
              dark, bevel=0.013, mtx=M)
    F = (M @ Matrix.Translation((x + 0.035, -0.07, 1.99))
         @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    b.ring(0.084, 0.048, 0.034, PAL['metal'], seg=14, frame=F, jit=0)
    b.box((x + 0.051, -0.07, 1.85), (0.035, 0.045, 0.174), PAL['metal'],
          bevel=0.006, mtx=M)
    for y in (0.34, 0.81):
        b.beam((x + 0.055, y, 1.73), (x + 0.055, y + 0.035, 2.16),
               0.030, 0.035, dark, mtx=M)
        b.box((x + 0.055, y, 1.77), (0.048, 0.064, 0.132),
              PAL['teal'], 'M_Wood', bevel=0.009, mtx=M)
    for row in range(3):
        for j in range(8):
            b.box((-D / 2 + 0.778 + 0.028 * row, 0.337 + j * 0.046, 1.107),
                  (0.020, 0.034, 0.013), PAL['stone_dark'], bevel=0.002, mtx=M)
    # Barrel hoops and lid stave lines.
    barrel = (D / 2 + 0.5, -1.7)
    for z, r in ((0.24, 0.337), (0.65, 0.354), (0.829, 0.364)):
        b.ring(r + 0.009, r - 0.013, 0.039, dark, seg=12,
               frame=M @ Matrix.Translation((*barrel, z)), jit=0)
    for j in range(-2, 3):
        y = j * 0.10
        d = 0.94 * math.sqrt(0.34 ** 2 - y ** 2)
        b.beam((barrel[0] - d, barrel[1] + y, 0.851), (barrel[0] + d, barrel[1] + y, 0.851),
               0.012, 0.009, PAL['wood_dark'], mtx=M)


def add_windmill_details(b, M):
    """Layer fitted foundation stone, tower courses, roof ribs and hub collar."""
    # Broad collar courses sit on the existing circular masonry/plaster shell.
    for z, radius in ((-0.02, 1.62), (0.36, 1.51), (5.18, 1.10)):
        b.cyl((0, 0, 0), radius, radius * 0.985, 0.10, PAL['stone_dark'], 'M_Stone',
              seg=12, mtx=M @ Matrix.Translation((0, 0, z)), jit=0.015)
    # Individual dressed blocks around the foot of the tower, each aligned to the curve.
    for k in range(12):
        a = 2 * math.pi * k / 12
        r = 1.56
        b.box((r * math.cos(a), r * math.sin(a), 0.28), (0.76, 0.16, 0.34),
              mix(PAL['stone'], PAL['stone_dark'], 0.2 if k % 3 else 0.48), 'M_Stone',
              rot=a + math.pi / 2, bevel=0.035, jit=0.02, mtx=M)
    # Subtle horizontal plaster courses and alternating shallow stone quoins.
    for z, radius in ((1.35, 1.34), (2.65, 1.22), (4.0, 1.11)):
        b.cyl((0, 0, 0), radius, radius - 0.025, 0.045, PAL['plaster_shade'], 'M_Plaster',
              seg=10, mtx=M @ Matrix.Translation((0, 0, z)), jit=0.0)
    for k in range(8):
        a = 2 * math.pi * k / 8
        r = 1.43 - 0.10 * (k % 2)
        b.box((r * math.cos(a), r * math.sin(a), 0.95 + (k % 2) * 0.38),
              (0.28, 0.14, 0.30), PAL['stone'], 'M_Stone', rot=a + math.pi / 2,
              bevel=0.025, jit=0.025, mtx=M)
    # Radial raised seams articulate the conical roof without changing its silhouette.
    for k in range(10):
        a = 2 * math.pi * k / 10
        c, s = math.cos(a), math.sin(a)
        b.beam((1.27 * c, 1.27 * s, 5.66), (0.08 * c, 0.08 * s, 7.44),
               0.045, 0.035, PAL['roof_dark'], 'M_Roof', mtx=M, jit=0.0)
    # Layered bearing plate around the sail shaft, outside the existing hub cylinder.
    b.cyl((0, 0, 0), 0.29, 0.29, 0.10, PAL['brass'], 'M_Wood', seg=12,
          rot=Matrix.Rotation(math.radians(90), 4, 'Y'), mtx=M @ Matrix.Translation((1.39, 0, 4.9)), jit=0.0)
    b.cyl((0, 0, 0), 0.23, 0.23, 0.12, PAL['wood_light'], 'M_Wood', seg=12,
          rot=Matrix.Rotation(math.radians(90), 4, 'Y'), mtx=M @ Matrix.Translation((1.50, 0, 4.9)), jit=0.0)


def add_windmill_sail_details(s):
    """Add canvas hems, panel seams, spars and hub fasteners in sail-local space."""
    for k in range(4):
        f = Matrix.Rotation(k * math.pi / 2 + math.radians(20), 4, 'X')
        # A cloth hem frames the existing canvas and gives it a tailored edge.
        for y in (0.08, 0.76):
            s.box((0.057, y, 2.30), (0.025, 0.055, 2.68), PAL['white'], 'M_Plaster',
                  jit=0.0, mtx=f)
        for z in (0.98, 3.62):
            s.box((0.058, 0.42, z), (0.026, 0.72, 0.055), PAL['white'], 'M_Plaster',
                  jit=0.0, mtx=f)
        # Narrow alternating canvas strips read as sewn gores between the battens.
        for z in (1.4, 2.0, 2.6, 3.2):
            s.box((0.058, 0.42, z), (0.025, 0.58, 0.025), PAL['pink'], 'M_Plaster',
                  jit=0.0, mtx=f)
        # Outer tip cap and a secondary inner spar reinforce the wooden frame.
        s.box((0.012, 0.42, 3.67), (0.16, 0.16, 0.15), PAL['wood_light'], 'M_Wood',
              bevel=0.025, jit=0.0, mtx=f)
        s.box((0.0, 0.42, 0.88), (0.13, 0.13, 0.12), PAL['wood_light'], 'M_Wood',
              bevel=0.02, jit=0.0, mtx=f)
    # End-grain cap on the central rotating hub.
    s.cyl((0.23, 0, 0), 0.14, 0.14, 0.035, PAL['brass'], 'M_Wood', seg=12,
          rot=Matrix.Rotation(math.radians(90), 4, 'Y'), jit=0.0)
