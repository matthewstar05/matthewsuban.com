"""The little arcade cabinet by the tree: a cosy-island take on a classic upright.

Cabinet space (the matrix M): +x out of the front, y across, z up from the ground. Everything is drawn with
jit=0 or its own random stream, so the island's shared streams aren't touched.
"""
import math
import random

from mathutils import Matrix, Vector

from .util import PAL, mix, srgb

BODY = PAL['blue']
SIDE = mix(PAL['blue'], srgb('#4d5f9a'), 0.35)
TRIM = PAL['pink']
PANEL = PAL['black']
COIN = srgb('#ff9a52')
# 4:3 screen opening, measured on the raked face (the CRT plane in src/world/Screens.ts matches it)
SCREEN_W, SCREEN_H = 0.48, 0.36
# side profile (x forward, z up): kick, coin door, control panel, raked screen, marquee, top, back
PROFILE = [(-0.36, 0.0), (0.30, 0.0), (0.30, 0.80), (0.53, 0.88), (0.55, 0.95), (0.37, 1.04), (0.30, 1.52),
           (0.39, 1.55), (0.39, 1.77), (-0.36, 1.77)]
HALF = 0.38          # half-width of the body; side panels sit outside it
SIDE_T = 0.03
# 3x5 pixel font, rows top to bottom
GLYPHS = {'P': ['###', '#.#', '###', '#..', '#..'], 'L': ['#..', '#..', '#..', '#..', '###'],
          'A': ['.#.', '#.#', '###', '#.#', '#.#'], 'Y': ['#.#', '#.#', '.#.', '.#.', '.#.']}


def _rake():
    """Frame on the raked screen face: x out of the screen, y across, z up the face; origin at its middle."""
    (x0, z0), (x1, z1) = PROFILE[5], PROFILE[6]
    tilt = math.atan2(x0 - x1, z1 - z0)                     # how far the face leans back
    return Matrix.Translation(((x0 + x1) / 2, 0, (z0 + z1) / 2)) @ Matrix.Rotation(-tilt, 4, 'Y')


def _deck():
    """Frame on the control panel: x toward its front edge, y across, z out of it; origin at its middle."""
    (x0, z0), (x1, z1) = PROFILE[4], PROFILE[5]
    a = math.atan2(z1 - z0, x0 - x1)
    return Matrix.Translation(((x0 + x1) / 2, 0, (z0 + z1) / 2)) @ Matrix.Rotation(a, 4, 'Y')


def _ccw(outline):
    """The outline wound counter-clockwise, so the extruded piece's faces point outward."""
    area = sum(u0 * v1 - u1 * v0 for (u0, v0), (u1, v1) in zip(outline, outline[1:] + outline[:1]))
    return outline if area > 0 else outline[::-1]


def _art(b, M, s):
    """Painted side art on side s (+1/-1): a low sun, two hills, a few sparkles. Each piece sinks 3 mm into the
    panel and stands `proud` mm out of it; nearer pieces stand further out, so no two faces share a plane."""
    rx = Matrix.Rotation(math.radians(90), 4, 'X')          # (u, v, w) -> (x, -w, z): u forward, v up
    y_out = s * (HALF + SIDE_T)

    def piece(outline, proud, col):
        sink = proud + 0.001                                # sunk and proud both differ per piece
        d = proud + sink
        y0 = y_out + proud if s > 0 else y_out + sink       # w runs toward -y: inward on +y, outward on -y
        b.extrude(_ccw(outline), d, col, 'M_Plain', frame=M @ Matrix.Translation((0, y0, 0)) @ rx, jit=0)

    piece([(-0.06 + 0.17 * math.cos(a), 1.22 + 0.17 * math.sin(a)) for a in (k * math.tau / 12 for k in range(12))],
          0.002, mix(PAL['brass'], PAL['pink'], 0.2))
    for (z0, amp, ph, col, proud, ins) in ((0.62, 0.07, 0.6, PAL['teal'], 0.002, 0.006),
                                           (0.42, 0.06, 2.1, mix(PAL['teal'], PAL['grass_deep'], 0.6), 0.0035, 0.0)):
        u0, u1 = -0.31 + ins, 0.26 - ins                    # the far hill sits inside the near one's edges
        top = [(u, z0 + amp * math.sin(u * 7.0 + ph)) for u in [u0 + k * (u1 - u0) / 10 for k in range(11)]]
        piece([(u1, 0.12 + ins), (u0, 0.12 + ins)] + top, proud, col)
    for (u, v, r) in ((0.12, 1.42, 0.035), (-0.24, 1.05, 0.025), (0.18, 1.02, 0.02)):
        piece([(u, v + r), (u + r * 0.5, v), (u, v - r), (u - r * 0.5, v)], 0.002, PAL['cream'])


def cabinet(b, g, M, rng=None):
    """Build the cabinet into b (solid) and g (glow) in M's space. Returns the screen's frame (for Slot_arcade)."""
    rng = rng or random.Random(21)
    rx = Matrix.Rotation(math.radians(90), 4, 'X')
    # body: the side profile across the full width; its two side faces are the darker side panels
    W2 = HALF + SIDE_T
    body = b.extrude(PROFILE, 2 * W2, BODY, 'M_Plain', frame=M @ Matrix.Translation((0, W2, 0)) @ rx, jit=0)
    b.paint(body[:2], SIDE, 'M_Plain', jit=0)
    # painted art and pink T-molding round each side's edge
    for s in (1, -1):
        _art(b, M, s)
        loop = PROFILE[1:] + PROFILE[:1]    # up the front, over the top, down the back; the bottom edge is on the ground
        loop = [(loop[0][0], -0.02)] + loop[1:-1] + [(loop[-1][0], -0.02)]   # both ends run into the ground
        b.tube([M @ Vector((x, s * (W2 - 0.013), z)) for x, z in loop], [0.019] * len(loop), TRIM, 'M_Plain', seg=6,
               jit=0)
    # wear: grime toward the floor, a little unevenness everywhere
    for f in body:
        c = f.calc_center_median()
        lz = (M.inverted() @ c).z
        k = (1 - 0.14 * max(0.0, 1 - lz / 0.3)) * (1 + rng.uniform(-0.03, 0.03))
        for lp in f.loops:
            col = lp[b.col]
            lp[b.col] = (col[0] * k, col[1] * k, col[2] * k, col[3])
    # kick plate, scuffed
    b.box((0.302, 0, 0.075), (0.016, 2 * HALF - 0.01, 0.14), PANEL, 'M_Plain', jit=0, mtx=M)
    for (yy, zz, w) in ((-0.18, 0.06, 0.09), (0.1, 0.09, 0.05), (0.22, 0.04, 0.07)):
        b.box((0.311, yy, zz), (0.004, w, 0.008), mix(PANEL, PAL['stone'], 0.45), 'M_Plain', jit=0, mtx=M)
    # coin door: a metal door with a brass price plate, two glowing coin slots, a lock and a coin-return flap
    b.box((0.303, 0, 0.5), (0.014, 0.27, 0.34), PAL['metal'], 'M_Plain', jit=0, mtx=M)
    b.box((0.311, 0, 0.5), (0.004, 0.24, 0.31), mix(PAL['metal'], PANEL, 0.4), 'M_Plain', jit=0, mtx=M)
    b.box((0.314, 0, 0.625), (0.004, 0.17, 0.03), PAL['brass'], 'M_Plain', jit=0, mtx=M)
    for yy in (-0.05, 0.05):
        b.box((0.314, yy, 0.555), (0.006, 0.055, 0.075), PAL['metal'], 'M_Plain', jit=0, mtx=M)
        g.box((0.317, yy, 0.555), (0.004, 0.01, 0.045), COIN, 'M_Glow', jit=0, mtx=M)
    b.cyl((0.313, 0.085, 0.43), 0.014, 0.014, 0.008, PAL['brass'], 'M_Plain', seg=8, jit=0,
          rot=Matrix.Rotation(math.radians(90), 4, 'Y'), mtx=M)
    b.box((0.314, -0.06, 0.4), (0.006, 0.07, 0.035), PANEL, 'M_Plain', jit=0, mtx=M)
    # control panel: dark deck, joystick, buttons
    D = M @ _deck()
    deck_len = (Vector(PROFILE[4]) - Vector(PROFILE[5])).length
    b.box((0, 0, 0.002), (deck_len - 0.01, 2 * HALF - 0.02, 0.012), PANEL, 'M_Plain', jit=0, mtx=D)
    b.box((deck_len / 2 - 0.021, 0, 0.0085), (0.03, 2 * HALF - 0.03, 0.002), mix(PANEL, PAL['stone'], 0.3), 'M_Plain', jit=0,
          mtx=D)     # worn front edge
    b.cyl((0.0, -0.17, 0.006), 0.045, 0.04, 0.012, PAL['metal'], 'M_Plain', seg=10, jit=0, mtx=D)
    b.cyl((0.0, -0.17, 0.01), 0.011, 0.011, 0.09, PAL['metal'], 'M_Plain', seg=6, jit=0, mtx=D)
    b.ico(tuple(D @ Vector((0.0, -0.17, 0.115))), 0.038, PAL['red'], 'M_Plain', sub=2, jit=0, smooth=True)
    for k, col in enumerate((PAL['brass'], PAL['teal'], PAL['pink'])):
        b.cyl((0.01, 0.02 + k * 0.075, 0.006), 0.026, 0.026, 0.018, col, 'M_Plain', seg=8, jit=0, mtx=D)
    b.cyl((-0.06, 0.27, 0.006), 0.014, 0.014, 0.012, PAL['white'], 'M_Plain', seg=6, jit=0, mtx=D)
    # screen: black bezel round a 4:3 opening, a dark backing behind it (the CRT plane goes in between)
    S = M @ _rake()
    face = (Vector(PROFILE[5]) - Vector(PROFILE[6])).length
    bw = (2 * HALF - SCREEN_W) / 2
    bh = (face - SCREEN_H) / 2
    for s in (1, -1):   # the strips meet edge to edge round the opening, so no two front faces overlap
        b.box((0.0075, 0, s * (SCREEN_H / 2 + (bh - 0.002) / 2)), (0.025, 2 * HALF - 0.004, bh - 0.002), PANEL, 'M_Plain',
              jit=0, mtx=S)
        b.box((0.0075, s * (SCREEN_W / 2 + (bw - 0.004) / 2), 0), (0.025, bw - 0.004, SCREEN_H), PANEL, 'M_Plain', jit=0,
              mtx=S)   # 2 mm short of the top strip's end, so their corners don't weld into one edge
    b.box((-0.002, 0, 0), (0.01, SCREEN_W + 0.01, SCREEN_H + 0.01), srgb('#1d1b24'), 'M_Plain', jit=0, mtx=S)
    # marquee: a backlit panel with a pixel title, under a little cap
    mz = (PROFILE[7][1] + PROFILE[8][1]) / 2
    mh = PROFILE[8][1] - PROFILE[7][1]
    g.box((0.395, 0, mz), (0.014, 2 * HALF - 0.06, mh - 0.04), PAL['cream'], 'M_Glow', jit=0, mtx=M)
    px = 0.021
    word = 'PLAY'
    width = (len(word) * 4 - 1) * px
    for li, ch in enumerate(word):
        for row, bits in enumerate(GLYPHS[ch]):
            runs, start = [], None
            for c, bit in enumerate(bits + '.'):
                if bit == '#' and start is None:
                    start = c
                elif bit != '#' and start is not None:
                    runs.append((start, c)); start = None
            for c0, c1 in runs:
                y = -width / 2 + (li * 4 + (c0 + c1) / 2) * px
                z = mz + (2 - row) * px
                col = (PAL['red'], mix(PAL['teal'], PAL['blue'], 0.5), mix(PAL['brass'], PAL['red'], 0.3), PAL['grass_deep'])[li]
                b.box((0.4035, y, z), (0.004, (c1 - c0) * px, px * 0.92), col, 'M_Plain', jit=0, mtx=M)   # +y reads left to right
    b.box((0.4, 0, PROFILE[8][1] + 0.005), (0.05, 2 * HALF + 2 * SIDE_T + 0.02, 0.03), TRIM, 'M_Plain', jit=0, mtx=M)
    b.box((0.396, 0, PROFILE[7][1] + 0.012), (0.024, 2 * HALF - 0.02, 0.022), PANEL, 'M_Plain', jit=0, mtx=M)
    return S


def stool(b, M, ground, at=(0.85, 0.55), h=0.46):
    """A little round stool (beside the cabinet by default). `ground(x, y)` gives the ground height in M's space."""
    seat = Vector((at[0], at[1], 0.0))
    h = max(ground(seat.x + 0.13 * math.cos(a), seat.y + 0.13 * math.sin(a)) for a in (0, 2.1, 4.2)) + h
    for a in (0.3, 2.4, 4.5):
        foot = Vector((seat.x + 0.15 * math.cos(a), seat.y + 0.15 * math.sin(a), 0))
        foot.z = ground(foot.x, foot.y) - 0.04
        top = Vector((seat.x + 0.1 * math.cos(a), seat.y + 0.1 * math.sin(a), h - 0.02))
        b.beam(tuple(foot), tuple(top), 0.03, 0.03, PAL['wood_dark'], 'M_Wood', mtx=M, jit=0)
    b.cyl((seat.x, seat.y, h - 0.03), 0.17, 0.17, 0.05, PAL['wood'], 'M_Wood', seg=10, jit=0, mtx=M)
    b.cyl((seat.x, seat.y, h + 0.015), 0.155, 0.14, 0.04, PAL['pink'], 'M_Plain', seg=10, jit=0, mtx=M)
