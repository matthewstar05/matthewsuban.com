"""Shared pieces for the cottage's interior (task 51): the plan's dimensions, the palette, the grain-aware builder and
the small parts every room uses (lanterns, books, arches, windows).

The plan is an L, seen from outside its inner corner (Blender units, Z up, the floor at z = 0):

            y
            ^   the apothecary wing      x 0 .. D,  y YA .. L
            |   +-----+
            |   |     |
            |   |     +-----------+
            |   | the living room |      the corner, and both wings up to x = XS and y = YA
            |   +-----------------+---------------+
            |   |                 |  the studio   |  x XS .. L,  y 0 .. D
            +---+-----------------+---------------+--> x
           (0, 0) the back corner: the inner faces of the two back walls meet here

Only the two back walls stand: 'wall L' (its inner face y = 0, running along +x, on the left of the picture) and
'wall R' (x = 0, along +y, on the right). The camera looks in from (+x, +y), so every wall that would face it is cut
away. The walls rise from EAVE at the wings' ends to PEAK at the back corner, under a band of roof.
"""
import math
import random

import bmesh
from mathutils import Matrix, Vector

from .util import PAL, Builder, empty, mix, srgb

R = math.radians

T = 0.15                 # wall thickness
D = 4.6                  # each wing's depth, from its back wall to the open front
L = 11.6                 # each wing's length, from the back corner to its open end
XS = 6.9                 # the living room / studio boundary (x)
YA = 6.9                 # the living room / apothecary boundary (y)
PEAK = 4.5               # the walls' top at the back corner
EAVE = 2.9               # the walls' top at the wings' ends
K = (PEAK - EAVE) / L    # how fast the top falls along a wall
PLATE = 2.55             # the horizontal timber plate along both back walls
RAIL = 0.95              # the chair rail


def roof_z(u):
    """The top of a back wall (the underside of the roof band) at u metres from the back corner along it."""
    return PEAK - K * u


# interior palette: the island's pastels, warmed for lamplight, with more timber
WOOD = PAL['wood']
WOOD_D = PAL['wood_dark']
WOOD_L = PAL['wood_light']
FLOOR = srgb('#c99b6d')
FLOOR_D = srgb('#b6865a')
FLOOR_S = srgb('#b98f66')
FLOOR_S2 = srgb('#a67e58')
PARQ = srgb('#cc9e6e')
PARQ_D = srgb('#b0835a')
PLASTER = srgb('#f6e8cf')
BEAM = srgb('#8a6248')
BEAM_D = srgb('#74503a')
PANEL = srgb('#b8875f')
PANEL_D = srgb('#a77a55')
STONE = PAL['stone']
STONE_D = PAL['stone_dark']
STONE_W = srgb('#cdb59b')
SOOT = srgb('#3a302c')
MUSTARD = srgb('#d9a441')
SAGE = srgb('#9db896')
ROSE = srgb('#e7a3a4')
TEAL = srgb('#6fa9a6')
CREAM = srgb('#fbefd9')
RUST = srgb('#c8704f')
INK = srgb('#3b3443')
BRASS = PAL['brass']
IRON = srgb('#403d4a')
STEEL = srgb('#c9ced8')
RUBBER = srgb('#3a3640')
LEATHER = srgb('#8d5a3d')
COPPER = srgb('#c97b4e')
TILE_A = srgb('#e9dcc4')
TILE_B = srgb('#7fa595')
GROUT = srgb('#d8cbb3')
ROOF_TOP = srgb('#c8705a')
ROOF_CUT = srgb('#5a3a33')
BOOKS = [srgb(c) for c in ('#c8704f', '#6fa9a6', '#d9a441', '#9db896', '#e7a3a4', '#7f8fc4', '#b5654f', '#efd7a8',
                           '#5e8f87', '#a77eaa', '#d98b5f', '#8fae6b', '#f0c9a0', '#4f6a8f')]
LEAF = srgb('#6f9e5c')
LEAF_D = srgb('#527f4b')
POT = PAL['roof_dark']
BUMPER = {'red': srgb('#c96a5d'), 'blue': srgb('#6489c4'), 'yellow': srgb('#e1b14e'), 'green': srgb('#71a26c'),
          'grey': srgb('#77727f')}
GLASS = [srgb(c) for c in ('#e8a75c', '#e9a3b4', '#7cc0b5', '#a68fd0', '#e8cf6a', '#efe6d6', '#6fae86', '#7d9ad8',
                           '#f0b9a0', '#c98bb0')]
SKY = srgb('#cfe3f3')


class CB(Builder):
    """A Builder that also records each face's grain direction (the 'Grain' attribute the cottage's wood reads):
    a box's grain runs along its longest side, a cylinder's along its axis, anything else has none (0, 0, 0).

    `xf`: a placement (a rotation about Z and a move) applied to everything when the object is built, so a piece
    can be modelled in its own coordinates and set down anywhere. The grain turns with it."""

    def __init__(self, xf=None):
        super().__init__()
        self.grain = self.bm.loops.layers.float_color.new('Grain')
        self.g = None
        self.xf = xf

    def _set_grain(self, faces, g):
        for f in faces:
            for lp in f.loops:
                lp[self.grain] = (g[0], g[1], g[2], 1.0)

    def paint(self, faces, color, mat='M_Plain', jit=0.05, smooth=False):
        out = super().paint(faces, color, mat, jit, smooth)
        self._set_grain(out, self.g or (0.0, 0.0, 0.0))
        return out

    def box(self, center, size, color, mat='M_Plain', rot=0.0, bevel=0.0, jit=0.05, mtx=None, grain=None):
        m = Matrix.Translation(center) @ Matrix.Rotation(rot, 4, 'Z')
        if mtx is not None:
            m = mtx @ m
        k = max(range(3), key=lambda i: size[i])
        axis = (m.to_3x3() @ Vector(tuple(1.0 if i == k else 0.0 for i in range(3)))).normalized()
        prev, self.g = self.g, tuple(grain if grain is not None else axis)
        try:
            return super().box(center, size, color, mat, rot, bevel, jit, mtx)
        finally:
            self.g = prev

    def cyl(self, center, r1, r2, h, color, mat='M_Plain', seg=8, rot=None, cap=True, jit=0.05, smooth=False, mtx=None):
        faces = super().cyl(center, r1, r2, h, color, mat, seg, rot, cap, jit, smooth, mtx)
        m = Matrix.Identity(4) if rot is None else rot
        if mtx is not None:
            m = mtx @ m
        self._set_grain(faces, (m.to_3x3() @ Vector((0, 0, 1))).normalized())
        return faces

    def lathe(self, base, profile, color, mat='M_Plain', seg=12, scale=(1.0, 1.0), rot=0.0, mtx=None, jit=0.0,
              stripes=None):
        """Revolve `profile` [(r, z), ...], bottom to top, about +Z at `base`. A point with r = 0 closes the end.
        `stripes`: two colours alternating round the sides (a barrel's staves)."""
        m = Matrix.Translation(base) @ Matrix.Rotation(rot, 4, 'Z')
        if mtx is not None:
            m = mtx @ m
        rings = []
        for r, z in profile:
            if r < 1e-6:
                rings.append([self.bm.verts.new(m @ Vector((0, 0, z)))])
            else:
                rings.append([self.bm.verts.new(m @ Vector((math.cos(a) * r * scale[0], math.sin(a) * r * scale[1], z)))
                              for a in (2 * math.pi * (k + 0.5) / seg for k in range(seg))])
        faces, sides = [], []
        for A, B in zip(rings, rings[1:]):
            if len(A) == 1 and len(B) == 1:
                continue
            for k in range(seg):
                j = (k + 1) % seg
                if len(A) == 1:
                    f = self.bm.faces.new((A[0], B[j], B[k]))
                elif len(B) == 1:
                    f = self.bm.faces.new((A[k], A[j], B[0]))
                else:
                    f = self.bm.faces.new((A[k], A[j], B[j], B[k]))
                    sides.append((k, f))
                faces.append(f)
        out = self.paint(faces, color, mat, jit)
        if stripes:
            mi = self.slot(mat)
            for k, f in sides:
                c = stripes[k % 2]
                f.material_index = mi
                for lp in f.loops:
                    lp[self.col] = c
        self._set_grain(out, (m.to_3x3() @ Vector((0, 0, 1))).normalized())
        return out

    def poly(self, pts, color, mat='M_Plain', jit=0.04):
        """A closed solid from a plan polygon with a z range per vertex: pts [(x, y, z_bottom, z_top), ...]."""
        lo = [self.bm.verts.new((x, y, z0)) for x, y, z0, z1 in pts]
        hi = [self.bm.verts.new((x, y, z1)) for x, y, z0, z1 in pts]
        n = len(pts)
        faces = [self.bm.faces.new(hi), self.bm.faces.new(list(reversed(lo)))]
        for i in range(n):
            j = (i + 1) % n
            faces.append(self.bm.faces.new((lo[i], lo[j], hi[j], hi[i])))
        return self.paint(faces, color, mat, jit)

    def build(self, name, coll, origin=None, extras=None, weld=True):
        if self.xf is not None:
            bmesh.ops.transform(self.bm, matrix=self.xf, verts=self.bm.verts)
            r = self.xf.to_3x3()
            for f in self.bm.faces:
                for lp in f.loops:
                    g = lp[self.grain]
                    v = r @ Vector((g[0], g[1], g[2]))
                    lp[self.grain] = (v.x, v.y, v.z, 1.0)
            if origin is not None:
                origin = tuple(self.xf @ Vector(origin))
        return super().build(name, coll, origin, extras, weld)


def E(name, coll, loc, xf=None, extras=None):
    """An empty, its location given in a piece's own coordinates when `xf` is its placement."""
    p = Vector(loc)
    if xf is not None:
        p = xf @ p
    return empty(name, coll, tuple(p), extras=extras)


def place(x, y, yaw_deg=0.0):
    """A placement: turn by yaw about Z, then move to (x, y)."""
    return Matrix.Translation((x, y, 0)) @ Matrix.Rotation(R(yaw_deg), 4, 'Z')


# ---------------------------------------------------------------------------------------------------- frames

# a wall frame maps (u, v, w) to the world: u along the wall away from the back corner, v up, w out through the wall
# (w = 0 is the wall's inner face; things in the room are at w < 0)
WALL_L = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))    # (u, -w, v)
WALL_R = Matrix(((0, 0, -1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))    # (-w, u, v)


def wall_at(F, u, v=0.0, w=0.0):
    return F @ Matrix.Translation((u, v, w))


def rect(u0, u1, v0, v1):
    return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


def arc(cu, cv, r, a0, a1, seg):
    return [(cu + math.cos(a0 + (a1 - a0) * k / seg) * r, cv + math.sin(a0 + (a1 - a0) * k / seg) * r)
            for k in range(seg + 1)]


def spans_minus(u0, u1, gaps):
    out = [(u0, u1)]
    for g0, g1 in gaps:
        nxt = []
        for a, c in out:
            if g1 <= a or g0 >= c:
                nxt.append((a, c))
                continue
            if g0 > a:
                nxt.append((a, g0))
            if g1 < c:
                nxt.append((g1, c))
        out = nxt
    return [(a, c) for a, c in out if c - a > 0.03]


def clip_poly(poly, x0, x1, y0, y1):
    """Sutherland-Hodgman: a convex polygon clipped to an axis-aligned rectangle."""
    def clip(pts, inside, cross):
        out = []
        for i, p in enumerate(pts):
            q = pts[i - 1]
            if inside(p):
                if not inside(q):
                    out.append(cross(q, p))
                out.append(p)
            elif inside(q):
                out.append(cross(q, p))
        return out

    def at_x(x):
        return lambda a, b: (x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]))

    def at_y(y):
        return lambda a, b: (a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), y)

    pts = list(poly)
    for inside, cross in ((lambda p: p[0] >= x0, at_x(x0)), (lambda p: p[0] <= x1, at_x(x1)),
                          (lambda p: p[1] >= y0, at_y(y0)), (lambda p: p[1] <= y1, at_y(y1))):
        if not pts:
            break
        pts = clip(pts, inside, cross)
    return pts


def voussoirs(b, F, uc, vs, r_in, r_out, w0, w1, n, color, mat, gap=0.006, key=0.0, rng=None):
    """An arch of n blocks over (uc, vs) between radii r_in and r_out, from w0 to w1 in frame F. `key` raises the
    middle block (a keystone) that much."""
    for k in range(n):
        a0 = math.pi * k / n + gap / r_out
        a1 = math.pi * (k + 1) / n - gap / r_out
        ro = r_out + (key if key and k == n // 2 else 0.0)
        wk0 = w0 - (0.015 if key and k == n // 2 else 0.0)
        pts = [(uc + math.cos(a0) * r_in, vs + math.sin(a0) * r_in), (uc + math.cos(a0) * ro, vs + math.sin(a0) * ro),
               (uc + math.cos(a1) * ro, vs + math.sin(a1) * ro), (uc + math.cos(a1) * r_in, vs + math.sin(a1) * r_in)]
        c = mix(color, STONE_D, rng.random() * 0.5) if rng else color
        b.extrude(pts, w1 - wk0, c, mat, frame=F @ Matrix.Translation((0, 0, wk0)), jit=0.02)


# ---------------------------------------------------------------------------------------------------- small parts

def lantern(b, g, top):
    """A hanging iron lantern (its top ring at `top`): a cage of bars round a warm glass, a little roof and a hook."""
    top = Vector(top)
    c = top - Vector((0, 0, 0.17))
    b.cyl(tuple(c + Vector((0, 0, 0.1))), 0.085, 0.02, 0.07, IRON, seg=6, jit=0)
    b.cyl(tuple(c - Vector((0, 0, 0.12))), 0.07, 0.075, 0.025, IRON, seg=6, jit=0)
    for k in range(6):
        a = 2 * math.pi * (k + 0.5) / 6
        p = c + Vector((math.cos(a) * 0.07, math.sin(a) * 0.07, 0))
        b.beam(p - Vector((0, 0, 0.1)), p + Vector((0, 0, 0.1)), 0.012, 0.012, IRON, jit=0)
    g.cyl(tuple(c - Vector((0, 0, 0.095))), 0.058, 0.058, 0.19, srgb('#ffd38f'), 'M_Glow', seg=6, jit=0)
    b.ring(0.025, 0.014, 0.01, IRON, seg=8, frame=Matrix.Translation(top) @ Matrix.Rotation(R(90), 4, 'X'))
    return c


def wall_lantern(b, g, F, u, v, reach=0.32):
    """An iron bracket from the wall in frame F, a lantern hanging off its end. Returns the lantern's centre."""
    p0 = F @ Vector((u, v, -0.01))
    p1 = F @ Vector((u, v, -reach))
    b.box((u, v - 0.06, -0.012), (0.1, 0.22, 0.024), BEAM_D, 'M_Wood', mtx=F)
    b.beam(p0, p1, 0.022, 0.022, IRON, jit=0)
    b.beam(F @ Vector((u, v - 0.16, -0.01)), F @ Vector((u, v, -reach * 0.7)), 0.016, 0.016, IRON, jit=0)
    return lantern(b, g, p1 - Vector((0, 0, 0.03)))


def sconce(b, g, F, u, v):
    """A candle sconce: a little backplate, an iron arm and a warm shade. Returns the flame's position."""
    b.box((u, v, -0.012), (0.12, 0.2, 0.024), BEAM, 'M_Wood', mtx=F)
    b.beam(F @ Vector((u, v - 0.02, -0.02)), F @ Vector((u, v - 0.02, -0.16)), 0.02, 0.02, INK)
    g.cyl((0, 0, 0), 0.07, 0.04, 0.12, srgb('#ffd79a'), 'M_Glow', seg=10, jit=0,
          mtx=F @ Matrix.Translation((u, v + 0.02, -0.18)) @ Matrix.Rotation(R(-90), 4, 'X'))
    return F @ Vector((u, v + 0.04, -0.18))


def books_row(b, M, u0, u1, v, depth, rng, max_h=0.27, lean=True):
    """Books standing along local +X from u0 to u1 on a shelf at height v (M: +X along the shelf, -Y into it)."""
    u = u0
    while u < u1 - 0.03:
        w = rng.uniform(0.028, 0.06)
        h = rng.uniform(0.17, max_h)
        if u + w > u1:
            break
        c = rng.choice(BOOKS)
        tilt = R(rng.uniform(8, 16)) if lean and rng.random() < 0.06 and u > u0 + 0.1 else 0.0
        mtx = M @ Matrix.Translation((u + w / 2, -depth / 2, v)) @ Matrix.Rotation(tilt, 4, 'Y') @ \
            Matrix.Translation((0, 0, h / 2))
        b.box((0, 0, 0), (w, depth * rng.uniform(0.7, 0.92), h), c, 'M_Plain', jit=0.04, mtx=mtx)
        if rng.random() < 0.5:   # a band on the spine
            b.box((0, depth * 0.42, h * rng.uniform(-0.3, 0.3)), (w * 1.02, 0.004, 0.018), mix(c, CREAM, 0.6), jit=0,
                  mtx=mtx)
        u += w + (0.012 if tilt else 0.002)
        if rng.random() < 0.08:
            u += 0.06   # a gap


def leafy(b, at, rng, n=13, h=(0.42, 0.76), reach=(0.10, 0.26), leaf=(0.065, 0.095), arc_deg=(0, 360)):
    """A bushy pot plant's leaves and stems, rising from `at` (the soil's middle)."""
    at = Vector(at)
    for k in range(n):
        ang = R(arc_deg[0] + (arc_deg[1] - arc_deg[0]) * k / max(1, n - 1)) + rng.uniform(-0.12, 0.12)
        hh = rng.uniform(*h)
        rr = rng.uniform(*reach)
        tip = at + Vector((math.cos(ang) * rr, math.sin(ang) * rr, hh))
        b.tube([at - Vector((0, 0, 0.02)), at + Vector((math.cos(ang) * rr * 0.4, math.sin(ang) * rr * 0.4,
                                                                    hh * 0.6)), tip], [0.012, 0.010, 0.007], LEAF_D, seg=5)
        for j in range(3):
            q = tip + Vector((math.cos(ang + j * 2.1) * 0.06, math.sin(ang + j * 2.1) * 0.06, rng.uniform(-0.05, 0.03)))
            b.ico(tuple(q), rng.uniform(*leaf), mix(LEAF, LEAF_D, rng.random()), sub=1, scale=(1.35, 0.95, 0.42),
                  noise_amt=0.12, jit=0.05)


def rng_for(seed):
    return random.Random(seed)
