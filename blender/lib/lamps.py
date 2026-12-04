"""The lamp family: one four-pane lantern shared by the path posts, the cottage door and the workshop eave.

Everything here is drawn with jit=0 or its own random stream, so the island's shared streams aren't touched.
"""
import math
import random

from mathutils import Matrix, Vector

from .util import PAL, Builder, mix, srgb

IRON = srgb('#4e423b')
IRON_HI = srgb('#6a5a4e')
VINE = srgb('#5f8a4a')
LEAF = srgb('#79a85a')
STYLE = 'crook'          # 'crook' (timber post, curled bracket), 'iron' (lantern on an iron post), 'hook' (shepherd's hook)
LANTERN_TOP = 0.37       # from a lantern's centre to the top of its hanging ring, at s=1


def replay(fn):
    """Run geometry that used to be built into a throwaway builder: its colour-jitter draws still happen, so the
    shared random streams (and everything built after it) stay exactly where they were."""
    d = Builder()
    fn(d)
    d.bm.free()


def pane_lantern(b, g, M, p, s=1.0, ring=True):
    """Four-pane lantern centred on p (in M's space): an iron frame round glowing panes, a peaked cap, a ring."""
    p = Vector(p)

    def at(dx, dy, dz):
        return tuple(p + Vector((dx, dy, dz)) * s)

    hw, hh = 0.1, 0.13
    rz = Matrix.Rotation(math.radians(45), 4, 'Z')
    b.box(at(0, 0, -hh - 0.016), (0.25 * s, 0.25 * s, 0.032 * s), IRON, 'M_Wood', jit=0, mtx=M)
    b.cyl(at(0, 0, -hh - 0.065), 0.03 * s, 0.09 * s, 0.045 * s, IRON, 'M_Wood', seg=4, rot=rz, jit=0, mtx=M)  # drip foot
    b.box(at(0, 0, hh + 0.014), (0.27 * s, 0.27 * s, 0.028 * s), IRON, 'M_Wood', jit=0, mtx=M)
    for sx, sy in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        b.box(at(sx * hw, sy * hw, 0), (0.03 * s, 0.03 * s, (2 * hh + 0.02) * s), IRON, 'M_Wood', jit=0, mtx=M)
    g.box(at(0, 0, 0), (0.19 * s, 0.19 * s, 0.27 * s), PAL['glow'], 'M_Glow', jit=0, mtx=M)
    b.cyl(at(0, 0, hh + 0.022), 0.2 * s, 0.02 * s, 0.156 * s, IRON_HI, 'M_Wood', seg=4, rot=rz, jit=0, mtx=M)
    if ring:
        top = Vector(at(0, 0, hh + 0.2))
        b.ring(0.045 * s, 0.028 * s, 0.022 * s, IRON, 'M_Wood', seg=5,
               frame=M @ Matrix.Translation(top) @ Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Translation((0, 0, -0.011 * s)), jit=0)


def _scroll(cx, cz, r0, turns, n, a0=0.0, y=0.0):
    """A flat spiral in the XZ plane, shrinking inward: points for a curled iron scroll."""
    pts = []
    for k in range(n + 1):
        t = k / n
        a = a0 + t * turns * math.tau
        r = r0 * (1 - 0.7 * t)
        pts.append((cx + math.cos(a) * r, y, cz + math.sin(a) * r))
    return pts


def _footing(b, M):
    b.box((0, 0, 0.02), (0.4, 0.4, 0.2), PAL['stone_dark'], 'M_Stone', jit=0, mtx=M)
    b.box((0, 0, 0.155), (0.28, 0.28, 0.1), PAL['stone'], 'M_Stone', jit=0, mtx=M)   # parts overlap, never just touch


def _vine(b, M, h0, h1, r, rng):
    n = 10
    pts = []
    for k in range(n + 1):
        t = k / n
        a = t * 2.2 * math.tau + 0.4
        pts.append((math.cos(a) * r, math.sin(a) * r, h0 + (h1 - h0) * t))
    b.tube([M @ Vector(q) for q in pts], [0.016 - 0.008 * k / n for k in range(n + 1)], VINE, 'M_Wood', seg=4, jit=0)
    for k in range(2, n, 2):
        q = Vector(pts[k])
        out = Vector((q.x, q.y, 0)).normalized()
        side = out.cross(Vector((0, 0, 1)))
        tip = q + out * 0.09 + Vector((0, 0, 0.03)) + side * rng.uniform(-0.03, 0.03)
        w = side * 0.03
        leaf = [q - out * 0.004, q + out * 0.05 + w + Vector((0, 0, 0.01)), tip, q + out * 0.05 - w + Vector((0, 0, 0.01))]
        back = [v - Vector((0, 0, 0.004)) for v in leaf]     # a thin closed slab, its stem end inside the vine
        b.mesh([tuple(M @ v) for v in leaf + back],
               [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)],
               mix(LEAF, VINE, rng.random() * 0.5), 'M_Wood', jit=0)


def lamp_post(b, g, M, rng, vine=False, style=None):
    """A path lamp in M's space (z up from the ground, +x the way the lantern hangs). The string lights tie on
    at 1.62 m on the post's axis, so every style has a collar there. Returns the lantern's centre."""
    style = style or STYLE
    hk = rng.uniform(0.96, 1.05)          # a little height variation
    rz = Matrix.Rotation(math.radians(45), 4, 'Z')
    _footing(b, M)
    collar = lambda r: b.cyl((0, 0, 1.595), r, r, 0.05, IRON, 'M_Wood', seg=8, jit=0, mtx=M)
    if style == 'crook':
        top = 0.22 + 1.68 * hk
        b.cyl((0, 0, 0.2), 0.08, 0.058, top - 0.2, PAL['wood_dark'], 'M_Wood', seg=4, rot=rz, jit=0, mtx=M)
        b.box((0, 0, top + 0.01), (0.15, 0.15, 0.04), PAL['wood_dark'], 'M_Wood', jit=0, mtx=M)
        b.cyl((0, 0, top + 0.02), 0.11, 0.01, 0.11, IRON_HI, 'M_Wood', seg=4, rot=rz, jit=0, mtx=M)
        collar(0.07)
        za = top - 0.16                       # the bracket arm
        arm = [(0.03, 0, za), (0.2, 0, za + 0.05), (0.38, 0, za + 0.06), (0.5, 0, za + 0.03)] + \
            _scroll(0.5, za - 0.035, 0.065, 0.85, 6, a0=math.radians(80))[1:]
        b.tube([M @ Vector(q) for q in arm], [0.02] * 3 + [0.017] * (len(arm) - 3), IRON, 'M_Wood', seg=4, jit=0)
        brace = _scroll(0.12, za - 0.27, 0.11, 0.7, 6, a0=math.radians(-95))[::-1] + [(0.3, 0, za + 0.055)]
        b.tube([M @ Vector(q) for q in brace], [0.012] * len(brace), IRON, 'M_Wood', seg=4, jit=0)
        hang = Vector((0.4, 0, za + 0.055))
        s = 0.95
        c = hang - Vector((0, 0, 0.03 + LANTERN_TOP * s))
        b.tube([M @ hang, M @ (hang - Vector((0, 0, 0.05)))], [0.008, 0.008], IRON, 'M_Wood', seg=4, jit=0)
    elif style == 'iron':
        top = 1.9 * hk
        b.cyl((0, 0, 0.2), 0.1, 0.045, 0.32, IRON, 'M_Wood', seg=8, jit=0, mtx=M)
        b.cyl((0, 0, 0.5), 0.04, 0.034, top - 0.5, IRON, 'M_Wood', seg=8, jit=0, mtx=M)
        collar(0.06)
        for side in (1, -1):
            sc = _scroll(0.0, top - 0.12, 0.13, 0.8, 7, a0=math.radians(90 - 90 * side))
            sc = [(q[0] * side, 0, q[2]) for q in sc]
            b.tube([M @ Vector(q) for q in sc], [0.013] * len(sc), IRON, 'M_Wood', seg=4, jit=0)
        b.cyl((0, 0, top - 0.01), 0.06, 0.08, 0.05, IRON, 'M_Wood', seg=8, jit=0, mtx=M)
        s = 1.05
        c = Vector((0, 0, top + 0.04 + (0.13 + 0.07) * s))
    else:  # hook
        top = 2.0 * hk
        b.cyl((0, 0, 0.2), 0.042, 0.034, top - 0.2, IRON, 'M_Wood', seg=6, jit=0, mtx=M)
        collar(0.06)
        hook = [(0.0, 0, top - 0.01)] + [(0.22 - math.cos(a) * 0.22, 0, top + math.sin(a) * 0.22)
                                          for a in [math.radians(d) for d in (25, 60, 95, 130, 165)]] + [(0.46, 0, top - 0.06)]
        b.tube([M @ Vector(q) for q in hook], [0.032, 0.03, 0.028, 0.026, 0.024, 0.022, 0.02], IRON, 'M_Wood', seg=6, jit=0)
        tail = _scroll(0.46, top - 0.12, 0.06, 0.8, 5, a0=math.radians(90))
        b.tube([M @ Vector(q) for q in tail], [0.016] * len(tail), IRON, 'M_Wood', seg=4, jit=0)
        hang = Vector((0.4, 0, top + 0.08))
        s = 0.95
        c = hang - Vector((0, 0, 0.03 + LANTERN_TOP * s))
        b.tube([M @ hang, M @ (hang - Vector((0, 0, 0.06)))], [0.008, 0.008], IRON, 'M_Wood', seg=4, jit=0)
    pane_lantern(b, g, M, c, s, ring=style != 'iron')
    if vine:
        _vine(b, M, 0.25, 1.45, 0.075 if style == 'crook' else 0.055, rng)
    return c
