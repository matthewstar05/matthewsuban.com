"""The workshop's insides: a retro computer with a real screen opening, and a lived-in build space.

Workshop space (the matrix M): +x out of the open front, y across, z up; the deck floor is at z = FLOOR, the
back wall's inside face at x = -D/2 + 0.09, the side walls' inside faces at y = +-(W/2 - 0.08). Everything is
drawn with jit=0 or a local random stream, so the island's shared streams aren't touched.
"""
import math
import random

from mathutils import Matrix, Vector

from .util import PAL, mix, srgb

FLOOR = 0.34
BENCH = 1.06                      # bench top
CORK = srgb('#c9a27a')
INK = srgb('#3b3f58')
STRIP = srgb('#ffc77a')           # warm under-shelf light
# the monitor's 4:3 screen opening (the CRT plane in src/world/Screens.ts matches it)
SCREEN_W, SCREEN_H = 0.36, 0.27


def _ccw(outline):
    area = sum(u0 * v1 - u1 * v0 for (u0, v0), (u1, v1) in zip(outline, outline[1:] + outline[:1]))
    return outline if area > 0 else outline[::-1]


def computer(b, g, M):
    """A beige desktop case with a CRT monitor on it. Returns the screen's frame (x out of it, y across, z up)."""
    y0 = 0.55
    shell, shade = PAL['cream'], mix(PAL['cream'], PAL['stone_dark'], 0.35)
    # desktop case: floppy slot, a power LED
    xf = -0.765                                   # the case's front, just behind the keyboard
    b.box((xf - 0.18, y0, BENCH + 0.052), (0.36, 0.64, 0.11), shell, 'M_Plaster', bevel=0.015, jit=0, mtx=M)
    b.box((xf + 0.002, y0 + 0.12, BENCH + 0.075), (0.008, 0.2, 0.014), INK, 'M_Plaster', jit=0, mtx=M)
    b.box((xf + 0.002, y0 - 0.2, BENCH + 0.07), (0.008, 0.08, 0.03), shade, 'M_Plaster', jit=0, mtx=M)
    g.box((xf + 0.003, y0 + 0.26, BENCH + 0.07), (0.008, 0.02, 0.012), srgb('#7ee08a'), 'M_Glow', jit=0, mtx=M)
    # monitor: a body (sunk 5 mm into the case) with the tube's housing behind
    z0, h = BENCH + 0.11, 0.5
    xm = xf - 0.015                               # the monitor's front face
    b.box((xm - 0.16, y0, z0 + h / 2 - 0.0025), (0.32, 0.56, h + 0.005), shell, 'M_Plaster', bevel=0.03, jit=0, mtx=M)
    b.cyl((0, 0, 0), 0.2, 0.12, 0.28, shade, 'M_Plaster', seg=4, jit=0,
          rot=Matrix.Rotation(math.radians(-90), 4, 'Y') @ Matrix.Rotation(math.radians(45), 4, 'Z'),
          mtx=M @ Matrix.Translation((xm - 0.3, y0, z0 + h / 2 + 0.01)))
    # front bezel round a 4:3 opening set a little above the middle, 1 cm in from the body's edges; a dark
    # backing (sunk 7 mm into the body) behind the opening. S: x out of the screen, origin 8 mm in front of the body.
    S = M @ Matrix.Translation((xm + 0.008, y0, z0 + h / 2 + 0.02))
    fw, top, bot = 0.54, h / 2 - 0.03, -(h / 2 + 0.01)
    for z_in, z_out in ((SCREEN_H / 2, top), (-SCREEN_H / 2, bot)):
        b.box((0.0025, 0, (z_in + z_out) / 2), (0.03, fw, abs(z_out - z_in)), shell, 'M_Plaster', jit=0, mtx=S)
    for s in (1, -1):   # 2 mm short of the top and bottom strips' ends, so their corners don't weld into one edge
        sw = fw / 2 - 0.002 - SCREEN_W / 2
        b.box((0.0025, s * (SCREEN_W / 2 + sw / 2), 0), (0.03, sw, SCREEN_H), shell, 'M_Plaster', jit=0, mtx=S)
    b.box((-0.006, 0, 0), (0.018, SCREEN_W + 0.01, SCREEN_H + 0.01), srgb('#1b2228'), 'M_Plaster', jit=0, mtx=S)
    # a badge and two knobs under the screen
    b.box((0.0185, -0.17, -SCREEN_H / 2 - 0.045), (0.004, 0.08, 0.018), PAL['brass'], 'M_Plaster', jit=0, mtx=S)
    for k in range(2):
        b.cyl((0.0165, 0.13 + k * 0.05, -SCREEN_H / 2 - 0.045), 0.012, 0.012, 0.01, shade, 'M_Plaster', seg=6, jit=0,
              rot=Matrix.Rotation(math.radians(90), 4, 'Y'), mtx=S)
    # the keyboard's curly cable, from its right end into the side of the case
    pts = []
    for k in range(29):
        t = k / 28
        c = Vector((-0.62 - 0.2 * t, 0.74 + 0.15 * t + 0.04 * math.sin(t * math.pi), BENCH + 0.015))
        a = t * math.tau * 6
        pts.append(M @ (c + Vector((0, 0.011 * math.cos(a), 0.011 * math.sin(a)))))
    b.tube(pts, [0.005] * len(pts), INK, 'M_Plain', seg=4, jit=0)
    return S


def _shelf(b, g, M, y0, y1, z, depth=0.24, strip=True):
    """A plank on two brackets against the back wall, with a warm light strip under its front edge."""
    xb = -1.5 + 0.09
    yc, w = (y0 + y1) / 2, y1 - y0
    b.box((xb + depth / 2 - 0.01, yc, z), (depth + 0.02, w, 0.035), PAL['wood'], 'M_Wood', bevel=0.006, jit=0, mtx=M)
    for yy in (y0 + 0.07, y1 - 0.07):
        b.beam((xb - 0.005, yy, z - 0.2), (xb + depth * 0.75, yy, z - 0.012), 0.03, 0.03, PAL['wood_dark'], 'M_Wood', mtx=M,
               jit=0)
    if strip:
        g.box((xb + depth - 0.05, yc, z - 0.022), (0.025, w - 0.1, 0.012), STRIP, 'M_Glow', jit=0, mtx=M)
    return xb, z + 0.0175


def _mementos(b, g, M, xb, ztop1, ztop2):
    """Little keepsakes from the projects: a voxel block (Voxism), a beacon crystal (Stratafall), a tiny
    floating island (this site), and some books."""
    # Voxism: a grass-topped block of eight voxels
    # eight voxels with 6 mm seams; a dark core joins them, and shows in the seams
    s, vx, vy = 0.07, xb + 0.12, 1.32
    zc = ztop1 + s - 0.001
    b.box((vx, vy, zc), (2 * s - 0.02, 2 * s - 0.02, 2 * s - 0.02), srgb('#4a3a33'), 'M_Plain', jit=0, mtx=M)
    for i in (-1, 1):
        for j in (-1, 1):
            for k in (-1, 1):
                col = (mix(PAL['grass'], PAL['grass_light'], 0.35 * (i * j > 0)) if k > 0 else
                       mix(PAL['dirt_dark'], PAL['bark'], 0.35 * (i * j < 0)))
                b.box((vx + i * s / 2, vy + j * s / 2, zc + k * s / 2), (s - 0.006, s - 0.006, s - 0.006), col, 'M_Plain',
                      jit=0, mtx=M)
    # this site: a model of the island on a little brass display stand (its rock tip rests in the cup)
    base = Vector((xb + 0.12, 1.66, ztop1 - 0.002))
    b.cyl(tuple(base), 0.055, 0.05, 0.018, PAL['wood_dark'], 'M_Wood', seg=8, jit=0, mtx=M)
    b.cyl(tuple(base + Vector((0, 0, 0.015))), 0.007, 0.007, 0.05, PAL['brass'], 'M_Plain', seg=6, jit=0, mtx=M)
    c = base + Vector((0, 0, 0.125))                  # the island's top
    b.cyl((0, 0, 0), 0.085, 0.0, 0.07, PAL['rock_warm'], 'M_Rock', seg=7, jit=0,
          rot=Matrix.Rotation(math.pi, 4, 'X'), mtx=M @ Matrix.Translation(c))
    b.cyl((0, 0, 0), 0.05, 0.0, 0.055, mix(PAL['rock_warm'], PAL['rock_dark'], 0.4), 'M_Rock', seg=5, jit=0,
          rot=Matrix.Rotation(math.pi, 4, 'X'), mtx=M @ Matrix.Translation(c + Vector((0.035, 0.03, -0.012))))
    b.cyl((0, 0, -0.004), 0.09, 0.088, 0.03, PAL['grass'], 'M_Plain', seg=7, jit=0, mtx=M @ Matrix.Translation(c))
    b.cyl((-0.03, 0.02, 0.024), 0.03, 0.0, 0.07, PAL['grass_deep'], 'M_Plain', seg=6, jit=0, mtx=M @ Matrix.Translation(c))
    b.box((0.03, -0.02, 0.045), (0.04, 0.045, 0.045), PAL['cream'], 'M_Plain', jit=0, mtx=M @ Matrix.Translation(c))
    b.cyl((0.03, -0.02, 0.066), 0.036, 0.0, 0.03, PAL['roof'], 'M_Plain', seg=4, jit=0,
          rot=Matrix.Rotation(math.radians(45), 4, 'Z'), mtx=M @ Matrix.Translation(c))
    # Stratafall: the beacon crystal on a dark plinth; it glows a cool teal at night
    p = Vector((xb + 0.12, 1.3, ztop2))
    b.cyl((0, 0, -0.002), 0.05, 0.045, 0.03, INK, 'M_Plain', seg=6, jit=0, mtx=M @ Matrix.Translation(p))
    for hh, rot in ((0.16, None), (0.05, Matrix.Rotation(math.pi, 4, 'X'))):   # two open cones that weld at the girdle
        g.cyl((0, 0, 0), 0.035, 0.0, hh, srgb('#7fe3df'), 'M_Glow', seg=6, jit=0, rot=rot, cap=False,
              mtx=M @ Matrix.Translation(p + Vector((0, 0, 0.075))))
    # books, one leaning
    for k, (col, hh, lean) in enumerate(((PAL['red'], 0.2, 0), (PAL['teal'], 0.18, 0), (PAL['brass'], 0.17, 18))):
        y = 1.56 + k * 0.045 + (0.06 if lean else 0)    # the leaning one just touches its neighbour's top
        rot = Matrix.Rotation(math.radians(lean), 4, 'X')
        b.box((0, 0, hh / 2), (0.15, 0.04, hh), col, 'M_Plain', bevel=0.004, jit=0,
              mtx=M @ Matrix.Translation((xb + 0.1 + (0.008 if lean else 0), y, ztop2 - 0.002)) @ rot)


def _cork_board(b, M, rng):
    """A cork board on the back wall, left of the tools: notes, a photo, an empty card for what's next."""
    xb = -1.5 + 0.09
    yc, zc, w, h = -1.5, 1.86, 0.66, 0.6
    b.box((xb + 0.009, yc, zc), (0.024, w, h), CORK, 'M_Wood', jit=0, mtx=M)     # front at xb + 0.021
    for s in (1, -1):   # the side strips sit 1 mm further back and stop 2 mm short, so no edges coincide
        b.box((xb + 0.02, yc, zc + s * (h / 2 + 0.012)), (0.03, w + 0.048, 0.024), PAL['wood_dark'], 'M_Wood', jit=0, mtx=M)
        b.box((xb + 0.019, yc + s * (w / 2 + 0.011), zc), (0.03, 0.022, h), PAL['wood_dark'], 'M_Wood', jit=0, mtx=M)
    cards = [(-0.19, 0.13, 0.17, 0.12, PAL['paper'], 4), (0.03, 0.16, 0.14, 0.14, mix(PAL['brass'], PAL['paper'], 0.5), -6),
             (0.2, 0.09, 0.15, 0.2, PAL['white'], 3), (-0.16, -0.12, 0.2, 0.15, srgb('#b9d8f2'), -3),
             (0.1, -0.14, 0.18, 0.13, mix(PAL['pink'], PAL['paper'], 0.4), 5)]
    for k, (u, v, cw, ch, col, tilt) in enumerate(cards):
        F = M @ Matrix.Translation((xb + 0.022, yc + u, zc + v)) @ Matrix.Rotation(math.radians(tilt), 4, 'X')
        b.box((0, 0, 0), (0.003, cw, ch), col, 'M_Plain', jit=0, mtx=F)
        if k == 2:   # a photo: a little landscape inside the white border
            b.box((0.002, 0, 0.015), (0.002, cw - 0.03, ch - 0.06), PAL['teal'], 'M_Plain', jit=0, mtx=F)
            b.box((0.0035, 0, -0.005), (0.002, cw - 0.034, 0.03), PAL['grass'], 'M_Plain', jit=0, mtx=F)
        elif k != 4:   # a few lines of writing (the pink card is blank, waiting for the next project)
            for li in range(3):
                b.box((0.002, -0.01 * li, ch / 2 - 0.035 - li * 0.025), (0.002, cw * (0.7 - 0.12 * li), 0.006), INK,
                      'M_Plain', jit=0, mtx=F)
        pin = (PAL['red'], PAL['teal'], PAL['brass'], PAL['red'], PAL['blue'])[k]
        b.cyl((0, 0, 0), 0.011, 0.011, 0.012, pin, 'M_Plain', seg=6, jit=0, rot=Matrix.Rotation(math.radians(90), 4, 'Y'),
              mtx=F @ Matrix.Translation((-0.0035, 0, ch / 2 - 0.015)))   # starts 2 mm into the cork


def _blueprint(b, M, x0, x1, z0, z1, wall_y, tilt, rng):
    """A blueprint sheet pinned to a side wall's inside face (wall_y), with white drawing lines."""
    s = 1 if wall_y > 0 else -1
    xc, zc, w, h = (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0
    F = (M @ Matrix.Translation((xc, wall_y - s * 0.003, zc)) @ Matrix.Rotation(math.radians(tilt), 4, 'Y'))
    b.box((0, 0, 0), (w, 0.008, h), srgb('#4f7fbf'), 'M_Plain', jit=0, mtx=F)
    lines = [(-0.25, 0.3, 0.5, 0.012), (-0.25, -0.3, 0.5, 0.012), (-0.25, 0.0, 0.012, 0.6), (0.25, 0.0, 0.012, 0.6),
             (0.05, 0.1, 0.3, 0.008), (0.1, -0.12, 0.008, 0.3), (-0.12, -0.05, 0.16, 0.16)]
    for k, (u, v, lw, lh) in enumerate(lines):
        if k == 6:   # a gear outline: a ring of short strokes, each along the ring
            for a in range(10):
                t = a * math.tau / 10
                b.box((0, 0, 0), (0.035, 0.002, 0.008), PAL['white'], 'M_Plain', jit=0,
                      mtx=F @ Matrix.Translation((u * w + 0.08 * math.cos(t), -s * 0.0069, v * h + 0.08 * math.sin(t)))
                      @ Matrix.Rotation(-t - math.pi / 2, 4, 'Y'))
            continue
        vert = lh > 0.1   # upright strokes sit 1.2 mm further out than flat ones, so where they cross no faces share a plane
        b.box((u * w * 0.9, -s * (0.0057 if vert else 0.0045), v * h * 0.9), (lw * w if vert else lw * w, 0.002, lh * h if vert else lh),
              PAL['white'], 'M_Plain', jit=0, mtx=F)
    for (u, v) in ((-0.45, 0.45), (0.45, 0.45)):
        b.cyl((0, 0, 0), 0.012, 0.012, 0.012, PAL['red'], 'M_Plain', seg=6, jit=0,
              rot=Matrix.Rotation(math.radians(90 * s), 4, 'X'), mtx=F @ Matrix.Translation((u * w, -s * 0.003, v * h)))


def _desk_lamp(b, g, M, x, y):
    """An angle-poise lamp on the bench, its shade over the work."""
    base = Vector((x, y, BENCH))
    elbow = base + Vector((-0.06, -0.14, 0.36))      # the arm swings across the bench, so it reads from the front
    head = base + Vector((0.12, 0.2, 0.44))
    col = PAL['teal']
    b.cyl(tuple(base - Vector((0, 0, 0.003))), 0.075, 0.065, 0.025, col, 'M_Plain', seg=10, jit=0, mtx=M)
    for p0, p1 in ((base + Vector((0, 0, 0.02)), elbow), (elbow, head)):
        b.beam(tuple(p0), tuple(p1), 0.016, 0.016, PAL['metal'], 'M_Plain', mtx=M, jit=0)
    b.ico(tuple(M @ elbow), 0.022, col, 'M_Plain', sub=1, jit=0)
    # the shade points down and forward
    d = Vector((0.35, 0.3, -1)).normalized()
    rot = d.to_track_quat('-Z', 'Y').to_matrix().to_4x4()
    b.cyl((0, 0, 0), 0.03, 0.085, 0.13, col, 'M_Plain', seg=8, jit=0, rot=rot @ Matrix.Rotation(math.pi, 4, 'X'),
          mtx=M @ Matrix.Translation(head))
    g.ico(tuple(M @ (head + d * 0.1)), 0.035, PAL['glow'], 'M_Glow', sub=1, jit=0)


def _coil(b, M, c, r, turns=3, axis_y=True):
    """A coil of extension cable hanging on a hook (loops slightly fanned out)."""
    for k in range(turns):
        tilt = math.radians(-12 + 12 * k)
        pts = []
        for i in range(19):
            a = i * math.tau / 18
            p = Vector((r * math.cos(a), 0.0, r * math.sin(a) - r))
            p = Matrix.Rotation(tilt, 3, 'Y') @ p      # fanned in the wall's plane
            pts.append(M @ (c + Vector((p.x, p.y + (0.012 * k if axis_y else 0), p.z))))
        b.tube(pts, [0.009] * len(pts), mix(PAL['red'], PAL['wood_dark'], 0.2), 'M_Plain', seg=4, jit=0)
    b.beam(tuple(c + Vector((0, -0.02, 0.01))), tuple(c + Vector((0, 0.05, 0.03))), 0.018, 0.018, PAL['metal'], 'M_Plain',
           mtx=M, jit=0)


def _crate(b, M, c, size, rot, col, rng, lid=False):
    """A plank crate standing on the floor."""
    F = M @ Matrix.Translation(c - Vector((0, 0, 0.003))) @ Matrix.Rotation(math.radians(rot), 4, 'Z')
    sx, sy, sz = size
    b.box((0, 0, sz / 2), (sx, sy, sz), col, 'M_Wood', bevel=0.012, jit=0, mtx=F)
    for z in (0.3, 0.7):   # plank gaps on the two faces you see
        b.box((sx / 2 + 0.002, 0, sz * z), (0.006, sy - 0.04, 0.012), PAL['wood_dark'], 'M_Wood', jit=0, mtx=F)
        b.box((0, -sy / 2 - 0.002, sz * z), (sx - 0.04, 0.006, 0.012), PAL['wood_dark'], 'M_Wood', jit=0, mtx=F)
    if not lid:   # spare parts poking out of the top
        for (u, v, rr, hh, pc) in ((0.06, -0.05, 0.03, 0.12, PAL['metal']), (-0.07, 0.06, 0.05, 0.05, PAL['brass']),
                                   (0.0, 0.08, 0.012, 0.2, PAL['wood_light'])):
            b.cyl((u, v, sz - 0.04), rr, rr, hh, pc, 'M_Plain', seg=6, jit=0, mtx=F)


def _rug(b, M, c, rx, ry):
    """A small oval rug in three layers: tops and bottoms each 2 mm apart, so no two share a plane."""
    rx_m = Matrix.Translation(c)
    for k, (s, col) in enumerate(((1.0, PAL['cream']), (0.86, mix(PAL['red'], PAL['pink'], 0.3)), (0.42, PAL['teal']))):
        n = 12
        pts = [(rx * s * math.cos(a), ry * s * math.sin(a)) for a in (i * math.tau / n + math.pi / n for i in range(n))]
        b.extrude(_ccw(pts), 0.008 + 0.004 * k, col, 'M_Plain', frame=M @ rx_m @ Matrix.Translation((0, 0, -0.004 - 0.002 * k)),
                  jit=0)


def _plant(b, M, c, rng):
    """A potted plant with long faceted leaves."""
    F = M @ Matrix.Translation(c - Vector((0, 0, 0.003)))
    b.cyl((0, 0, 0), 0.14, 0.17, 0.26, mix(PAL['roof'], PAL['dirt_dark'], 0.3), 'M_Plain', seg=8, jit=0, mtx=F)
    b.cyl((0, 0, 0.25), 0.175, 0.175, 0.04, mix(PAL['roof'], PAL['dirt_dark'], 0.15), 'M_Plain', seg=8, jit=0, mtx=F)
    b.cyl((0, 0, 0.27), 0.15, 0.15, 0.015, PAL['bark_dark'], 'M_Plain', seg=8, jit=0, mtx=F)
    for k in range(8):
        a = k * math.tau / 8 + rng.uniform(-0.2, 0.2)
        L = rng.uniform(0.42, 0.62)
        lean = math.radians(rng.uniform(10, 32))
        col = mix(PAL['grass_deep'], PAL['grass'], rng.uniform(0, 0.7))
        leaf = [(0, -0.02), (0.035, L * 0.35), (0, L), (-0.035, L * 0.35)]
        LF = (F @ Matrix.Translation((0.03 * math.cos(a), 0.03 * math.sin(a), 0.25)) @ Matrix.Rotation(a, 4, 'Z')
              @ Matrix.Rotation(lean, 4, 'Y') @ Matrix.Rotation(math.radians(90), 4, 'X'))
        b.extrude(_ccw(leaf), 0.006, col, 'M_Plain', frame=LF @ Matrix.Translation((0, 0, -0.003)), jit=0)


def interior(b, g, M, ground_stool):
    """The lived-in build space round the bench. `ground_stool` is arcade.stool."""
    rng = random.Random(22)
    xb, top1 = _shelf(b, g, M, 1.13, 1.86, 1.66)
    _, top2 = _shelf(b, g, M, 1.13, 1.86, 2.06)
    _mementos(b, g, M, xb, top1, top2)
    _shelf(b, g, M, -1.08, 1.08, 2.44, depth=0.2)                 # over the pegboard: its strip lights the tools
    _cork_board(b, M, rng)
    _blueprint(b, M, -1.05, -0.2, 1.3, 2.0, 2.0 - 0.08, -3, rng)   # the side wall you see from the plaza
    _blueprint(b, M, -0.9, -0.3, 1.45, 1.95, -(2.0 - 0.08), 4, rng)
    _desk_lamp(b, g, M, -1.14, -0.28)
    _coil(b, M, Vector((0.3, 1.88, 1.6)), 0.11)
    _crate(b, M, Vector((-1.0, -0.95, FLOOR)), (0.42, 0.46, 0.36), 6, PAL['wood_light'], rng)
    _crate(b, M, Vector((-0.98, 1.0, FLOOR)), (0.38, 0.4, 0.3), -9, mix(PAL['wood'], PAL['wood_light'], 0.5), rng, lid=True)
    _rug(b, M, Vector((0.32, -0.05, FLOOR)), 0.72, 0.5)   # its +x edge clear of a plank edge
    _plant(b, M, Vector((0.95, -1.55, FLOOR)), rng)
    ground_stool(b, M, lambda x, y: FLOOR, at=(-0.25, 0.25), h=0.6)
