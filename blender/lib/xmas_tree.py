"""The living room's Christmas tree (task 56): a fir behind the sofa, made here for two uses.

* `build_xmas_tree.py` makes the tree you see (src/assets/cottage/tree.glb and tree_lod1.glb):
  - a tapered trunk
  - eleven whorls of branches that droop and lift at the tip, with side twigs
  - needles as real little triangles, in tufts along every twig
  - glass baubles, a beaded garland, red bows and wooden stars
  - the wires of three strings of bulbs (the page draws and twinkles the bulbs from their positions)
  - the star on top
  Its depth is baked into its vertex colours, not into the room's light-map atlas.
* `build_cottage.py` puts the tree's skirt, stand and presents into the room like any other prop. A low copy of the
  tree goes in the Proxies, where it shades the floor and blocks light in every bake. The bulbs' light gets a bake of
  its own, `tree`.

One seed places everything, so the tree on the page and the one in the bake are the same tree. Both LODs share every
ornament and bulb; only the needles and the meshes' rounding thin out.
"""
import math
import random

import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

from .util import srgb

BASE = Vector((5.95, 3.85, 0.0))   # the trunk's foot: behind the sofa, left of the floor's bend, by the studio's edge
TOP = 1.97                         # the leader's tip
Z0, ZT, R0 = 0.36, 1.92, 0.64      # the lowest whorl, where the outline closes, the widest reach
STAND_TOP = 0.14                   # the iron stand's lid, which the trunk stands in
STAR_Z = 2.04                      # the star's centre
STAR_FACE = Vector((0.7071, 0.7071, 0.0))   # it faces out of the house's open front, toward every camera

# colours (sRGB in, linear out)
NEEDLE_IN, NEEDLE_MID, NEEDLE_OUT = srgb('#132b25'), srgb('#214b38'), srgb('#36663d')
NEEDLE_TIP, NEEDLE_NEW, FROST = srgb('#4f8546'), srgb('#86b05e'), srgb('#e2ece6')
BLUE_SHIFT, GOLD_SHIFT = srgb('#1d4a4a'), srgb('#56682f')
BARK, BARK_L = srgb('#4f3628'), srgb('#7a5741')
BAUBLE_COLS = [srgb(h) for h in ('#a3172b', '#d9a441', '#1f7a7a', '#efe6d2', '#6b2a5a')]   # red, gold, teal, ivory, plum
BAND = srgb('#e8c26a')
CAP = srgb('#c9b27a')
BEADS = [srgb('#d6a646'), srgb('#efe1c2'), srgb('#d6a646'), srgb('#b8323a')]
BOW, BOW_D = srgb('#c4262f'), srgb('#8e1a22')
WOOD_STAR, WOOD_STAR_D = srgb('#ddb07a'), srgb('#b08050')
STAR = srgb('#ffe6a6')
WIRE = srgb('#1b3324')
# the bulbs: warm white, about 2700 K, in five shades a little either side of it (2550-2850 K) so the strings look
# like real old-fashioned bulbs rather than one flat colour. A bulb's shade is (its place on the string + 2 x its
# string) mod 5; the page works the same out from the bulb's index (src/cottage/Tree.ts)
PALETTE = ('#ffa957', '#ffa24c', '#ffaf61', '#ffa553', '#ffb468')
STRINGS, PER_STRING = 3, 46
BULB_LEN, BULB_RAD = 0.024, 0.0085   # a bulb (socket to tip) and its glass's radius, as the page draws it


def radius(z):
    """The outline: how far the boughs reach at height z."""
    t = min(max((ZT - z) / (ZT - Z0), 0.0), 1.15)
    return 0.03 + (R0 - 0.03) * t ** 0.92


def three(v):
    """Blender (x, y, z) -> three (x, z, -y)."""
    return [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]


def _along(pts, s):
    n = len(pts) - 1
    f = min(max(s, 0.0), 1.0) * n
    j = min(int(f), n - 1)
    return pts[j].lerp(pts[j + 1], f - j), (pts[j + 1] - pts[j]).normalized()


def _seg_dist(p, A, B):
    AB = B - A
    t = np.clip(((p - A) * AB).sum(1) / np.maximum((AB * AB).sum(1), 1e-12), 0.0, 1.0)
    return np.linalg.norm(A + AB * t[:, None] - p, axis=1)


# ---------------------------------------------------------------------------------------------------- meshes

class Acc:
    """Triangles with a colour and a normal per vertex, gathered from many small parts."""

    def __init__(self):
        self.v, self.f, self.c, self.n = [], [], [], []
        self.count = 0

    def add(self, V, F, C, N):
        V = np.asarray(V, float).reshape(-1, 3)
        F = np.asarray(F, np.int64).reshape(-1, 3).copy()
        N = np.asarray(N, float).reshape(-1, 3)
        C = np.asarray(C, float)
        if C.ndim == 1:
            C = np.tile(C, (len(V), 1))
        # wind every triangle to agree with its vertices' normals, so a one-sided material shows its outside
        a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
        flip = (np.cross(b - a, c - a) * (N[F[:, 0]] + N[F[:, 1]] + N[F[:, 2]])).sum(1) < 0
        F[flip] = F[flip][:, [0, 2, 1]]
        self.v.append(V)
        self.f.append(F + self.count)
        self.c.append(C)
        self.n.append(N)
        self.count += len(V)

    def extend(self, other):
        base = self.count
        for V, F, C, N in zip(other.v, other.f, other.c, other.n):
            self.v.append(V)
            self.f.append(F + base)
            self.c.append(C)
            self.n.append(N)
        self.count += other.count

    @property
    def tris(self):
        return int(sum(len(f) for f in self.f))

    def arrays(self):
        return np.concatenate(self.v), np.concatenate(self.f), np.concatenate(self.c), np.concatenate(self.n)


def flat(V, F, col, centre):
    """Unshared, flat-shaded faces, each turned to face away from `centre`."""
    V = np.asarray(V, float)
    F = np.asarray(F, np.int64).copy()
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    n = np.cross(b - a, c - a)
    out = (a + b + c) / 3 - np.asarray(centre, float)
    flip = (n * out).sum(1) < 0
    F[flip] = F[flip][:, [0, 2, 1]]
    n[flip] *= -1
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    return V[F].reshape(-1, 3), np.arange(len(F) * 3).reshape(-1, 3), col, np.repeat(n, 3, axis=0)


def sphere(c, r, seg, rings, col, band=None, scale=(1.0, 1.0, 1.0)):
    """A UV sphere with true normals; `band` = (set of ring numbers, colour) paints stripes."""
    V = [(0.0, 0.0, 1.0)]
    ring_of = [0]
    for i in range(1, rings):
        th = math.pi * i / rings
        for j in range(seg):
            ph = 2 * math.pi * j / seg
            V.append((math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th)))
            ring_of.append(i)
    V.append((0.0, 0.0, -1.0))
    ring_of.append(rings)
    last = len(V) - 1
    F = [(0, 1 + j, 1 + (j + 1) % seg) for j in range(seg)]
    for i in range(rings - 2):
        a0, a1 = 1 + i * seg, 1 + (i + 1) * seg
        for j in range(seg):
            j1 = (j + 1) % seg
            F += [(a0 + j, a1 + j, a1 + j1), (a0 + j, a1 + j1, a0 + j1)]
    b0 = 1 + (rings - 2) * seg
    F += [(b0 + j, last, b0 + (j + 1) % seg) for j in range(seg)]
    U = np.array(V)
    S = np.array(scale)
    P = U * r * S + np.asarray(c, float)
    N = U / S
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    C = np.tile(np.asarray(col, float), (len(V), 1))
    if band:
        for k, rk in enumerate(ring_of):
            if rk in band[0]:
                C[k] = band[1]
    return P, np.array(F), C, N


def tube(pts, radii, sides, col, closed=False):
    """A tube along a polyline (parallel-transported rings), its normals pointing out from the axis."""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    V, N, prev = [], [], None
    for i, p in enumerate(pts):
        if closed:
            t = (pts[(i + 1) % n] - pts[(i - 1) % n]).normalized()
        else:
            t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        if prev is None:
            nn = t.cross(Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))).normalized()
        else:
            nn = prev - t * prev.dot(t)
            nn = nn.normalized() if nn.length > 1e-6 else t.cross(Vector((0, 0, 1))).normalized()
        prev = nn
        bb = t.cross(nn)
        for s in range(sides):
            ang = 2 * math.pi * s / sides
            d = nn * math.cos(ang) + bb * math.sin(ang)
            V.append(tuple(p + d * radii[i]))
            N.append(tuple(d))
    F = []
    for i in range(n if closed else n - 1):
        i1 = (i + 1) % n
        for s in range(sides):
            s1 = (s + 1) % sides
            a, b, c, d = i * sides + s, i * sides + s1, i1 * sides + s1, i1 * sides + s
            F += [(a, b, c), (a, c, d)]
    return np.array(V), np.array(F), col, np.array(N)


def ribbon(pts, width, normal_fn, col):
    """A flat strip along a polyline (the bulbs' wire), facing `normal_fn(point)`."""
    V, N, F = [], [], []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        nrm = normal_fn(p)
        side = t.cross(nrm).normalized() * (width / 2)
        V += [tuple(p - side), tuple(p + side)]
        N += [tuple(nrm), tuple(nrm)]
        if i:
            a = 2 * (i - 1)
            F += [(a, a + 1, a + 3), (a, a + 3, a + 2)]
    return np.array(V), np.array(F), col, np.array(N)


def star_shape(c, face, up, r_out, r_in, thick, depth, col):
    """A five-pointed star, its faces rising to a ridge at the centre (`depth`) from points `thick` deep."""
    c = Vector(c)
    face = Vector(face).normalized()
    side = up.cross(face).normalized()
    up2 = face.cross(side)
    ring = []
    for k in range(10):
        a = math.pi / 2 + k * math.pi / 5
        r = r_out if k % 2 == 0 else r_in
        ring.append(c + (side * math.cos(a) + up2 * math.sin(a)) * r)
    V = [tuple(c + face * depth), tuple(c - face * depth)]
    V += [tuple(p + face * thick) for p in ring] + [tuple(p - face * thick) for p in ring]
    F = []
    for k in range(10):
        k1 = (k + 1) % 10
        F += [(0, 2 + k, 2 + k1), (1, 12 + k1, 12 + k), (2 + k, 12 + k, 12 + k1), (2 + k, 12 + k1, 2 + k1)]
    return flat(V, F, col, c)


def cylinder(c, axis, r, h, sides, col):
    c, axis = Vector(c), Vector(axis).normalized()
    n1 = axis.cross(Vector((0, 0, 1)) if abs(axis.z) < 0.9 else Vector((1, 0, 0))).normalized()
    n2 = axis.cross(n1)
    lo = [c + (n1 * math.cos(2 * math.pi * k / sides) + n2 * math.sin(2 * math.pi * k / sides)) * r for k in range(sides)]
    V = [tuple(p) for p in lo] + [tuple(p + axis * h) for p in lo]
    F = [(k, (k + 1) % sides, sides + (k + 1) % sides) for k in range(sides)]
    F += [(k, sides + (k + 1) % sides, sides + k) for k in range(sides)]
    F += [(sides, sides + k, sides + k + 1) for k in range(1, sides - 1)]
    F += [(0, k + 1, k) for k in range(1, sides - 1)]
    return flat(V, F, col, c + axis * h / 2)


def bead(c, r, col):
    """An octahedron with rounded (radial) normals: a bead, a couple of pixels across."""
    d = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]
    V = np.asarray(c, float) + np.array(d, float) * r
    F = [(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5)]
    return V, np.array(F), col, np.array(d, float)


# ---------------------------------------------------------------------------------------------------- the plan

def plan(seed=56):
    """The tree's skeleton and every ornament and bulb (the same for both LODs)."""
    rng = random.Random(seed)
    trunk = [Vector((BASE.x + 0.004 * math.sin(z * 4.0), BASE.y + 0.003 * math.cos(z * 3.0), z))
             for z in np.linspace(STAND_TOP + 0.003, TOP, 13)]
    branches = []
    NW = 11
    for i in range(NW):
        u = i / (NW - 1)                           # 0 at the bottom whorl, 1 at the top
        z = Z0 + (ZT - 0.12 - Z0) * u ** 0.95
        nb = round(9 - 4 * u)
        off = i * 2.39996 + rng.uniform(-0.2, 0.2)
        for k in range(nb):
            th = off + 2 * math.pi * k / nb + rng.uniform(-0.22, 0.22)
            zb = z + rng.uniform(-0.035, 0.035)
            Lb = radius(zb) * rng.uniform(0.84, 1.03)
            droop = 0.26 + 0.3 * (1 - u)
            bend = rng.uniform(-0.16, 0.16)
            pts = []
            for j in range(8):
                s = j / 7
                dz = Lb * (0.24 * s - droop * s * s + 1.5 * max(0.0, s - 0.7) ** 2)
                a = th + bend * s * s
                r = 0.018 + Lb * s
                pts.append(Vector((BASE.x + math.cos(a) * r, BASE.y + math.sin(a) * r, zb + dz)))
            twigs = []
            nt = max(0, round(Lb / 0.07))
            for t in range(nt):
                s = 0.2 + 0.72 * (t + 0.5) / nt + rng.uniform(-0.03, 0.03)
                p, tan = _along(pts, s)
                horiz = Vector((tan.x, tan.y, 0)).normalized()
                perp = Vector((-horiz.y, horiz.x, 0)) * (1 if t % 2 == 0 else -1)
                ang = rng.uniform(0.75, 1.0)
                d = horiz * math.cos(ang) + perp * math.sin(ang)
                d.z = tan.z * 0.5 + rng.uniform(-0.1, 0.22)
                d.normalize()
                lt = (0.36 * Lb * (1 - 0.6 * s) + 0.035) * rng.uniform(0.8, 1.1)
                twigs.append([p, p + d * lt * 0.5 + Vector((0, 0, -0.01 * lt)),
                              p + d * lt + Vector((0, 0, (0.02 - 0.04 * (1 - u)) * lt))])
            branches.append(dict(pts=pts, u=u, L=Lb, th=th, z=zb, twigs=twigs,
                                 r0=0.012 * (Lb / 0.6) ** 0.5 + 0.003))
    # the solid parts things must keep clear of: the trunk and the branches' wood (twigs carry only needles)
    A, B, RAD = [], [], []
    for j in range(len(trunk) - 1):
        A.append(trunk[j])
        B.append(trunk[j + 1])
        RAD.append(0.05)
    for br in branches:
        for j in range(len(br['pts']) - 1):
            A.append(br['pts'][j])
            B.append(br['pts'][j + 1])
            RAD.append(br['r0'] * (1 - j / 8) + 0.002)
    A, B, RAD = np.array(A), np.array(B), np.array(RAD)

    def wood_gap(p):
        return float((_seg_dist(np.asarray(p, float), A, B) - RAD).min())

    def out_from_wood(p, need):
        p = Vector(p)
        for _ in range(14):
            if wood_gap(p) >= need:
                break
            radial = Vector((p.x - BASE.x, p.y - BASE.y, 0)).normalized()
            p = p + radial * 0.006 + Vector((0, 0, 0.002))
        return p

    # the strings of bulbs: three spirals from just under the top to the lowest boughs, bulbs evenly along each wire
    bulbs = []
    for s in range(STRINGS):
        th0 = 2 * math.pi * s / STRINGS + 0.4
        ts = np.linspace(0.0, 1.0, 3000)
        z = 1.74 - (1.74 - 0.42) * ts
        th = th0 + 2 * math.pi * 3.4 * ts
        r = np.array([radius(v) for v in z]) * 0.93
        xyz = np.stack([BASE.x + r * np.cos(th), BASE.y + r * np.sin(th), z], 1)
        cum = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(xyz, axis=0), axis=1))])
        for k, d in enumerate(np.linspace(cum[-1] * 0.01, cum[-1] * 0.99, PER_STRING)):
            p = Vector(xyz[min(int(np.searchsorted(cum, d)), len(xyz) - 1)])
            p = out_from_wood(p, 0.02)
            radial = Vector((p.x - BASE.x, p.y - BASE.y, 0)).normalized()
            dirn = (radial * 0.75 + Vector((0, 0, 0.62)) +
                    Vector((rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15), 0))).normalized()
            bulbs.append(dict(p=p, d=dirn, s=s, k=k, c=(k + 2 * s) % 5))
    bulb_balls = [(b['p'] + b['d'] * (BULB_LEN * 0.4), BULB_LEN * 0.62) for b in bulbs]
    # each string's wire, sagging a little between bulbs and tucked in toward the trunk, over the wood and under the
    # bulbs it passes
    def wire_point(q, radial):
        for _ in range(16):
            if wood_gap(q) < 0.007:
                q = q + radial * 0.002 + Vector((0, 0, 0.004))       # up and over, the way a wire drapes
            elif any((q - c).length < r + 0.006 for c, r in bulb_balls):
                q = q - Vector((0, 0, 0.005))
            else:
                break
        return q

    wires = []
    for s in range(STRINGS):
        bs = [b for b in bulbs if b['s'] == s]
        pts = []
        for b0, b1 in zip(bs, bs[1:]):
            for f in (0.0, 0.2, 0.4, 0.6, 0.8):
                p = (b0['p'] - b0['d'] * 0.003).lerp(b1['p'] - b1['d'] * 0.003, f)     # into each socket from below
                radial = Vector((p.x - BASE.x, p.y - BASE.y, 0)).normalized()
                q = p - Vector((0, 0, 0.016 * math.sin(math.pi * f))) - radial * 0.01 * math.sin(math.pi * f)
                if f:
                    q = wire_point(q, radial)
                pts.append(q)
        pts.append(bs[-1]['p'] - bs[-1]['d'] * 0.003)
        for _ in range(3):      # where a stretch still cuts through a bough, lift its middle over it
            fixed = [pts[0]]
            for a, b in zip(pts, pts[1:]):
                worst = min((a.lerp(b, f) for f in (0.15, 0.3, 0.5, 0.7, 0.85)), key=wood_gap)
                if wood_gap(worst) < 0.006:
                    fixed.append(wire_point(worst, Vector((worst.x - BASE.x, worst.y - BASE.y, 0)).normalized()))
                fixed.append(b)
            pts = fixed
        wires.append(pts)
    WA = np.array([tuple(a) for w in wires for a in w[:-1]])
    WB = np.array([tuple(b) for w in wires for b in w[1:]])

    def near_bulbs(p, need):
        return any((p - c).length < r + need for c, r in bulb_balls)

    # the beaded garland: three loops the other way round, in swags that dip between the boughs
    beads = []
    ts = np.linspace(0.0, 1.0, 6000)
    loops, swags = 3, 5
    gz = 1.52 - (1.52 - 0.62) * ts
    uu = (ts * loops * swags) % 1.0
    gz = gz - (0.045 + 0.035 * ts) * np.sin(np.pi * uu)
    gth = 1.3 - 2 * math.pi * loops * ts
    gr = np.array([radius(v) for v in gz]) * 0.97 + 0.02 + 0.012 * np.sin(np.pi * uu)
    gxyz = np.stack([BASE.x + gr * np.cos(gth), BASE.y + gr * np.sin(gth), gz], 1)
    cum = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(gxyz, axis=0), axis=1))])
    for k, d in enumerate(np.arange(0.0, cum[-1], 0.029)):
        p = Vector(gxyz[min(int(np.searchsorted(cum, d)), len(gxyz) - 1)])
        p = out_from_wood(p, 0.0072 + 0.004)
        for _ in range(6):
            if not near_bulbs(p, 0.0072 + 0.004):
                break
            p = p + Vector((p.x - BASE.x, p.y - BASE.y, 0)).normalized() * 0.006
        beads.append(dict(p=p, r=0.0072 if k % 4 != 3 else 0.006, c=BEADS[k % 4]))

    # baubles hang under the boughs on short hooks, in the gaps; wooden stars hang the same way; bows sit on top
    cands = []
    for bi, br in enumerate(branches):
        if br['u'] > 0.82:
            continue
        for s in (0.5, 0.6, 0.7, 0.8, 0.9):
            cands.append((bi, s + rng.uniform(-0.04, 0.04)))
    rng.shuffle(cands)
    taken = []          # (centre, radius) of every ornament so far

    def clear(c, r, gap, wood=None):
        if wood_gap(c) < (r + 0.004 if wood is None else wood) or near_bulbs(c, r + gap):
            return False
        if any((c - b['p']).length < r + b['r'] + gap for b in beads):
            return False
        if _seg_dist(np.asarray(c, float), WA, WB).min() < r + gap:
            return False
        return all((c - q).length > r + rq + gap + 0.012 for q, rq in taken)

    def under(br, s):
        """Where a hook meets a bough: just under its wood."""
        return _along(br['pts'], s)[0] - Vector((0, 0, br['r0'] * (1 - 0.75 * s) + 0.0015))

    baubles, stars, bows = [], [], []
    for bi, s in cands:
        br = branches[bi]
        hang, _ = _along(br['pts'], s)
        if len(baubles) < 44:
            rad = (0.0175 + 0.0125 * (1 - br['u'])) * rng.uniform(0.9, 1.06)
            hook = 0.018 + rng.uniform(0.0, 0.01)
            c = hang - Vector((0, 0, hook + rad))
            if c.z > 0.3 and clear(c, rad, 0.008):
                baubles.append(dict(c=c, r=rad, hang=under(br, s), u=br['u']))
                taken.append((c, rad))
                continue
        if len(stars) < 8 and br['u'] < 0.75:
            rad = 0.03
            c = hang - Vector((0, 0, 0.02 + rad))
            if c.z > 0.32 and clear(c, rad, 0.008):
                stars.append(dict(c=c, r=rad, hang=under(br, s)))
                taken.append((c, rad))
                continue
    for bi, br in enumerate(branches):
        if len(bows) >= 7:
            break
        if not 0.1 < br['u'] < 0.8 or bi % 3:
            continue
        # a bow tied at a bough's tip: its knot just above the end, its tails falling forward, clear of the wood
        p, tan = _along(br['pts'], 1.0)
        o = Vector((tan.x, tan.y, 0)).normalized()
        c = p + o * 0.012 + Vector((0, 0, 0.018))
        if clear(c, 0.034, 0.006, wood=0.012):
            bows.append(dict(c=c, out=o))
            taken.append((c, 0.034))
    # colours: no bauble the same colour as one beside it, and the five used about equally
    used = [0] * 5
    for b in baubles:
        near = {o['col'] for o in baubles if 'col' in o and (o['c'] - b['c']).length < 0.32}
        options = [k for k in range(5) if k not in near] or list(range(5))
        b['col'] = min(options, key=lambda k: (used[k], rng.random()))
        used[b['col']] += 1
        b['band'] = rng.random() < 0.28 and b['col'] != 1
    return dict(trunk=trunk, branches=branches, bulbs=bulbs, wires=wires, beads=beads, baubles=baubles, stars=stars,
                bows=bows)


# ---------------------------------------------------------------------------------------------------- building it

def _needles(P, T, rem, sc, per, width, length, rs, rb):
    """`per` needles in a tuft at each point: splayed round the twig, lifting a little toward the light."""
    M = len(P)
    up = np.array([0.0, 0.0, 1.0])
    ref = np.where(np.abs(T[:, 2:3]) < 0.9, up, np.array([1.0, 0.0, 0.0]))
    n1 = np.cross(T, ref)
    n1 /= np.linalg.norm(n1, axis=1, keepdims=True)
    n2 = np.cross(T, n1)
    # a fir's needles fan out over the top and the sides of a twig, few hang beneath it: spread each tuft over that
    # arc (n2 points down off a level twig, so the arc is centred on -n2)
    fan = (np.arange(per)[None, :] + rs.uniform(0.15, 0.85, (M, per))) / per
    phi = 1.5 * np.pi + (fan - 0.5) * 2 * (0.5 * np.pi + 0.55)
    alpha = rs.uniform(0.85, 1.25, (M, per))
    D = (T[:, None, :] * np.cos(alpha)[..., None] +
         (n1[:, None, :] * np.cos(phi)[..., None] + n2[:, None, :] * np.sin(phi)[..., None]) * np.sin(alpha)[..., None])
    D += np.array([0.0, 0.0, 0.18])
    D /= np.linalg.norm(D, axis=2, keepdims=True)
    tipness = np.clip(1 - rem / 0.07, 0, 1)
    Lg = length * sc[:, None] * rs.uniform(0.78, 1.15, (M, per)) * (1 - 0.3 * tipness[:, None])
    # each needle starts at the wood's surface (out along itself until it's clear of the twig's radius)
    perp = np.linalg.norm(D - (D * T[:, None, :]).sum(2, keepdims=True) * T[:, None, :], axis=2)
    start = (rb[:, None] + 0.0008 + width * 0.5) / np.maximum(perp, 0.3) + 0.0012
    base = P[:, None, :] + T[:, None, :] * rs.uniform(-0.01, 0.01, (M, per, 1)) + D * start[..., None]
    side = np.cross(D, T[:, None, :])
    side /= np.linalg.norm(side, axis=2, keepdims=True) + 1e-9
    beta = rs.uniform(-0.7, 0.7, (M, per))
    side = side * np.cos(beta)[..., None] + np.cross(D, side) * np.sin(beta)[..., None]
    v0 = base - side * width / 2
    v1 = base + side * width / 2
    v2 = base + D * Lg[..., None]
    tip = np.repeat(tipness[:, None], per, axis=1)
    return v0.reshape(-1, 3), v1.reshape(-1, 3), v2.reshape(-1, 3), tip.reshape(-1)


def _resample(pts, step, start, rs):
    pts = np.asarray([tuple(p) for p in pts], float)
    d = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    cum = np.concatenate([[0.0], np.cumsum(d)])
    L = cum[-1]
    if L - start < step * 0.5:
        return None
    s = np.arange(start + rs.uniform(0, step), L, step)
    if not len(s):
        return None
    P = np.stack([np.interp(s, cum, pts[:, k]) for k in range(3)], 1)
    j = np.clip(np.searchsorted(cum, s) - 1, 0, len(d) - 1)
    T = (pts[j + 1] - pts[j]) / np.maximum(d[j], 1e-9)[:, None]
    return P, T, L - s, s / L


def volume_normal(V):
    """The tree's soft, rounded shading normal at each point: out from the trunk, and up."""
    rel = V - np.array([BASE.x, BASE.y, 0.0])
    reach = np.array([max(radius(z), 0.1) for z in V[:, 2]])
    n = np.stack([rel[:, 0] / reach * 0.95, rel[:, 1] / reach * 0.95, np.full(len(V), 0.5)], 1)
    return n / np.linalg.norm(n, axis=1, keepdims=True)


def parts(pl, lod, needle_budget):
    """The tree as three meshes: `foliage` (wood, needles, wire, garland, bows, wooden stars), `baubles` and `star`,
    and each of foliage's parts alone (for the audit). LOD 0 is the close one, LOD 1 the light one."""
    rs = np.random.default_rng(56 + lod)
    hi = lod == 0
    wood, glass, top = Acc(), Acc(), Acc()
    wire_a, bead_a, wstar_a, bow_a = Acc(), Acc(), Acc(), Acc()

    tr = pl['trunk']
    radii = [0.048 * (1 - 0.82 * (p.z - tr[0].z) / (TOP - tr[0].z)) + 0.006 for p in tr]
    V, F, _, N = tube(tr, radii, 8 if hi else 5, BARK)
    C = np.array([BARK if (k // (8 if hi else 5) + k) % 3 else BARK_L for k in range(len(V))])
    wood.add(V, F, C, N)
    for br in pl['branches']:
        pts = br['pts'] if hi else [br['pts'][k] for k in (0, 3, 6, 7)]
        n = len(pts)
        wood.add(*tube(pts, [br['r0'] * (1 - 0.75 * j / (n - 1)) for j in range(n)], 3, BARK_L if br['u'] > 0.6 else BARK))
    for w in pl['wires']:
        def outward(p):
            return Vector((p.x - BASE.x, p.y - BASE.y, 0.15)).normalized()
        wire_a.add(*ribbon(w if hi else w[::3] + [w[-1]], 0.0045, outward, WIRE))
    for b in (pl['beads'] if hi else pl['beads'][::2]):           # the light one: half as many, a little bigger
        bead_a.add(*bead(tuple(b['p']), b['r'] if hi else b['r'] * 1.22, b['c']))
    for s in pl['stars']:
        radial = Vector((s['c'].x - BASE.x, s['c'].y - BASE.y, 0)).normalized()
        wstar_a.add(*star_shape(s['c'], radial, Vector((0, 0, 1)), s['r'], s['r'] * 0.45, 0.004, 0.008, WOOD_STAR))
        wstar_a.add(*ribbon([s['c'] + Vector((0, 0, s['r'] * 0.9)), s['hang']], 0.003, lambda p, r=radial: r, BOW_D))
    for bw in pl['bows']:
        o = bw['out']
        side = Vector((-o.y, o.x, 0))
        c = bw['c']
        bow_a.add(*sphere(tuple(c), 0.009, 6 if hi else 4, 4 if hi else 3, BOW_D, scale=(1.0, 1.0, 1.1)))
        for sg in (-1, 1):
            # each loop a flat band of ribbon, seen from the front as a filled loop
            k = 7 if hi else 5
            loop = [c + side * sg * (0.018 + 0.016 * math.cos(a)) + Vector((0, 0, 0.011 * math.sin(a) + 0.004)) +
                    o * 0.004 * math.cos(a) for a in np.linspace(math.pi, -math.pi, k + 1)]
            bow_a.add(*ribbon(loop, 0.011, lambda p, o=o: o, BOW))
            tail = [c, c + o * 0.012 + side * sg * 0.012 + Vector((0, 0, -0.02)),
                    c + o * 0.022 + side * sg * 0.022 + Vector((0, 0, -0.04))]
            bow_a.add(*ribbon(tail, 0.011, lambda p, o=o: o, BOW))
    for k, b in enumerate(pl['baubles']):
        col = BAUBLE_COLS[b['col']]
        seg, rings = (8, 6) if hi else (6, 4)
        band = ({2, 3} if hi else {2}, BAND) if b['band'] else None
        glass.add(*sphere(tuple(b['c']), b['r'], seg, rings, col, band))
        capz = b['c'] + Vector((0, 0, b['r'] * 0.9))
        glass.add(*cylinder(capz, (0, 0, 1), b['r'] * 0.32, b['r'] * 0.32, 6 if hi else 4, CAP))
        radial = Vector((b['c'].x - BASE.x, b['c'].y - BASE.y, 0)).normalized()
        glass.add(*ribbon([capz + Vector((0, 0, b['r'] * 0.3)), b['hang']], 0.0025, lambda p, r=radial: r, CAP))
    top_c = Vector((BASE.x, BASE.y, STAR_Z))
    top.add(*star_shape(top_c, STAR_FACE, Vector((0, 0, 1)), 0.095, 0.042, 0.012, 0.022, STAR))
    top.add(*cylinder(Vector((BASE.x, BASE.y, TOP + 0.001)), (0, 0, 1), 0.013, top_c.z - 0.06 - TOP, 6, STAR))

    # needles: tufts along every branch, twig and the leader, kept off every ornament, bulb, bead and wire
    polys = []      # (points, needle scale, length bare at the base, wood radius at the start and the end)
    for br in pl['branches']:
        sc = 1.0 + 0.32 * (1 - br['u'])
        polys.append((br['pts'], sc, 0.06, br['r0'], br['r0'] * 0.25))
        for tw in br['twigs']:
            polys.append((tw, sc * 0.92, br['r0'] + 0.006, 0.0, 0.0))      # bare where it leaves the bough
    lead = [(p, r) for p, r in zip(tr, radii) if p.z > 1.7]
    polys.append(([p for p, _ in lead], 0.9, 0.0, lead[0][1], lead[-1][1]))
    per, width, length = (4, 0.013, 0.05) if hi else (4, 0.018, 0.058)
    total = 0.0
    for pts, _, start, _, _ in polys:
        d = sum((Vector(pts[j + 1]) - Vector(pts[j])).length for j in range(len(pts) - 1))
        total += max(0.0, d - start)
    step = total * per / (needle_budget * 1.22)
    P, T, REM, SC, RB = [], [], [], [], []
    for pts, sc, start, rb0, rb1 in polys:
        r = _resample(pts, step, start, rs)
        if r is None:
            continue
        P.append(r[0])
        T.append(r[1])
        REM.append(r[2])
        SC.append(np.full(len(r[0]), sc))
        RB.append(rb0 + (rb1 - rb0) * r[3])
    v0, v1, v2, tipness = _needles(np.concatenate(P), np.concatenate(T), np.concatenate(REM), np.concatenate(SC),
                                   per, width, length, rs, np.concatenate(RB))
    # what they keep off (centre, radius)
    obs = [(b['c'], b['r'] + 0.006) for b in pl['baubles']]
    obs += [(b['c'] + Vector((0, 0, b['r'] + 0.008)), 0.008) for b in pl['baubles']]           # the caps and hooks
    for b in pl['baubles'] + pl['stars']:
        crown = b['c'] + Vector((0, 0, b['r']))
        n = max(1, int((b['hang'] - crown).length / 0.005))
        obs += [(crown.lerp(b['hang'], (i + 0.5) / n), 0.0045) for i in range(n)]
    obs += [(s['c'], s['r'] + 0.004) for s in pl['stars']]
    obs += [(b['c'], 0.042) for b in pl['bows']]
    obs += [(b['c'] + b['out'] * 0.016 + Vector((0, 0, -0.03)), 0.022) for b in pl['bows']]     # their tails
    obs += [(b['p'] + b['d'] * (BULB_LEN * 0.4), BULB_LEN * 0.62 + 0.003) for b in pl['bulbs']]
    obs += [(b['p'], b['r'] + 0.0035) for b in pl['beads']]
    for w in pl['wires']:
        for p0, p1 in zip(w, w[1:]):
            n = max(1, int((p1 - p0).length / 0.008))
            obs += [(p0.lerp(p1, (i + 0.5) / n), 0.0055) for i in range(n)]
    obs.append((Vector((BASE.x, BASE.y, STAR_Z)), 0.1))
    for br in pl['branches']:                   # the wood, as beads of its own radius (a needle never starts in it)
        pts = br['pts']
        for j in range(len(pts) - 1):
            rj = br['r0'] * (1 - 0.75 * (j + 0.5) / (len(pts) - 1))
            n = max(1, int((pts[j + 1] - pts[j]).length / 0.005))
            obs += [(pts[j].lerp(pts[j + 1], (i + 0.5) / n), rj) for i in range(n)]
    for j in range(len(tr) - 1):
        n = max(1, int((tr[j + 1] - tr[j]).length / 0.006))
        obs += [(tr[j].lerp(tr[j + 1], (i + 0.5) / n), (radii[j] + radii[j + 1]) / 2) for i in range(n)]
    kd = KDTree(len(obs))
    for i, (c, _) in enumerate(obs):
        kd.insert(c, i)
    kd.balance()
    reach = max(r for _, r in obs)
    mids = (v0 + v1) / 2
    keep = np.ones(len(v0), bool)
    for i in range(len(v0)):
        m = Vector(mids[i])
        hl = (Vector(v2[i]) - m).length
        for co, j, dist in kd.find_range((m + Vector(v2[i])) / 2, hl / 2 + reach + width):
            c, r = obs[j]
            if _seg_dist(np.asarray(c, float), mids[i:i + 1], v2[i:i + 1])[0] < r + width / 2:
                keep[i] = False
                break
    idx = np.flatnonzero(keep)
    if len(idx) > needle_budget:
        idx = np.sort(rs.choice(idx, needle_budget, replace=False))
    v0, v1, v2, tipness = v0[idx], v1[idx], v2[idx], tipness[idx]
    # colour: deep blue-green inside to fresh green at the tips; new growth lighter, a little frost on a few
    base = (v0 + v1) / 2
    rr = np.hypot(base[:, 0] - BASE.x, base[:, 1] - BASE.y) / np.array([radius(z) for z in base[:, 2]])
    rr = np.clip(rr, 0, 1.2)

    def lerp(a, b, t):
        return np.asarray(a)[None, :] + (np.asarray(b) - np.asarray(a))[None, :] * t[:, None]

    def smooth(e0, e1, x):
        t = np.clip((x - e0) / (e1 - e0), 0, 1)
        return t * t * (3 - 2 * t)
    n = len(v0)
    c = lerp(NEEDLE_IN, NEEDLE_MID, smooth(0.15, 0.6, rr))
    c = c + (lerp(NEEDLE_MID, NEEDLE_OUT, smooth(0.55, 1.0, rr)) - c) * smooth(0.55, 1.0, rr)[:, None]
    hue = rs.uniform(-1, 1, n)
    c = c + (np.where(hue[:, None] < 0, np.asarray(BLUE_SHIFT)[None, :], np.asarray(GOLD_SHIFT)[None, :]) - c) * \
        (np.abs(hue) * 0.22)[:, None]
    c = c * rs.uniform(0.84, 1.14, n)[:, None]
    tipc = c + (np.asarray(NEEDLE_TIP)[None, :] - c) * (0.25 + 0.4 * np.clip(rr, 0, 1))[:, None]
    tipc = tipc + (np.asarray(NEEDLE_NEW)[None, :] - tipc) * (0.4 * tipness * smooth(0.7, 1.0, rr))[:, None]
    frost = (rs.random(n) < 0.045) & (rr > 0.8)
    tipc[frost] = tipc[frost] + (np.asarray(FROST)[None, :] - tipc[frost]) * 0.6
    c[:, 3] = 1.0
    tipc[:, 3] = 1.0
    V = np.stack([v0, v1, v2], 1).reshape(-1, 3)
    C = np.stack([c * 0.92, c, tipc], 1).reshape(-1, 4)
    needles = Acc()
    needles.add(V, np.arange(len(V)).reshape(-1, 3), C, volume_normal(V))
    foliage = Acc()
    for a in (wood, needles, wire_a, bead_a, wstar_a, bow_a):
        foliage.extend(a)
    return dict(foliage=foliage, baubles=glass, star=top, needles=needles, wood=wood, wire=wire_a, beads=bead_a,
                wstars=wstar_a, bows=bow_a)


def to_object(acc, name, coll, normals='given'):
    """An Acc as a Blender mesh object: 'Col' per vertex (colours in [0, 1]) and its normals as custom normals."""
    V, F, C, N = acc.arrays()
    me = bpy.data.meshes.new(name)
    me.from_pydata(V.tolist(), [], F.tolist())
    me.update()
    col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    col.data.foreach_set('color', np.clip(C, 0, 1).astype(np.float32).ravel())
    me.color_attributes.active_color = col
    me.shade_smooth()
    if normals == 'given':
        me.normals_split_custom_set_from_vertices([tuple(n) for n in N])
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


# ---------------------------------------------------------------------------------------------------- for the room

def bake_lights(pl):
    """The bulbs' light in the room, for the `tree` bake: each string in five runs, a light for each run at its middle,
    just outside the boughs, so the light comes from all round the tree and up its height, warm white (about 2700 K).
    Returns [(position, '#rrggbb', watts)]."""
    out = []
    for s in range(STRINGS):
        bs = [b for b in pl['bulbs'] if b['s'] == s]
        for g in range(5):
            run = bs[g * len(bs) // 5:(g + 1) * len(bs) // 5]
            p = sum((b['p'] for b in run), Vector()) / len(run)
            radial = Vector((p.x - BASE.x, p.y - BASE.y, 0)).normalized()
            p = p + radial * 0.05
            out.append((p, PALETTE[(g + 2 * s) % 5], 3.6))
    return out


def proxy(pl, coll):
    """A light copy of the tree for the bakes (bake-only: never exported), so it shades the floor and its own light
    comes out between its boughs."""
    pp = parts(pl, 1, 5000)
    ob = to_object(pp['foliage'], 'Proxy_Tree', coll, normals=None)
    ob.data.materials.append(bpy.data.materials['M_Plain'])
    bb = to_object(pp['baubles'], 'Proxy_TreeBaubles', coll, normals=None)
    bb.data.materials.append(bpy.data.materials['M_Plain'])
    return ob


def skirt_and_presents(coll):
    """Under the tree, baked into the room: an iron stand, a quilted patchwork skirt with a soft trim, and five
    wrapped presents (and a hat box), all clear of the lowest boughs."""
    from .cottage_base import CB, INK, IRON
    from .util import mix
    b = CB()
    rng = random.Random(561)
    c0 = BASE
    # the stand: a cast-iron bowl on three feet, its lid where the trunk stands
    b.lathe((c0.x, c0.y, 0.004), [(0, 0), (0.15, 0), (0.158, 0.018), (0.128, 0.122), (0.138, 0.136), (0, STAND_TOP - 0.004)],
            IRON, 'M_Plain', seg=16)
    # the skirt: rings of quilted patches around the stand, puffed between the stitch lines, with a fur trim
    red, cream, green = srgb('#b8323a'), srgb('#efe3c8'), srgb('#3f6b4a')
    fur = srgb('#f3eee6')
    seg = 40
    rad = [0.168, 0.2, 0.262, 0.325, 0.33, 0.392, 0.455, 0.46, 0.52, 0.548, 0.554, 0.58, 0.61, 0.64]
    kind = ['s', 'p', 'p', 's', 'p', 'p', 's', 'p', 'p', 's', 'f', 'f', 'f']   # band between rad[i] and rad[i+1]
    patch = [0, 0, 0, None, 1, 1, None, 2, 2, None, None, None, None]

    def zf(r, a):
        mound = 0.011 + 0.02 * (1 - r / 0.64) ** 1.5             # the rim stays 6 mm or more off the boards
        folds = 0.005 * math.sin(5 * a + 0.6) * (r / 0.64) ** 2
        return mound + folds

    def zat(i, a):
        r = rad[i]
        z = zf(r, a)
        if 9 < i:                                                 # the trim: a soft roll
            z += 0.012 * math.sin(math.pi * (r - rad[10]) / (rad[-1] - rad[10]))
        elif i in (0, 3, 4, 6, 7, 9):
            z -= 0.002                                            # stitch lines pull in
        else:
            z += 0.004                                            # the quilting puffs up between them
        return z
    for i in range(len(rad) - 1):
        for j in range(seg):
            a0, a1 = 2 * math.pi * j / seg, 2 * math.pi * (j + 1) / seg
            if kind[i] == 's':
                col = mix(mix(red, cream, 0.5), INK, 0.35)
            elif kind[i] == 'f':
                col = mix(fur, cream, rng.random() * 0.4)
            else:
                k = (j // 5 + patch[i]) % 3
                col = (red, cream, green)[k]
            q = [(c0.x + math.cos(a) * r, c0.y + math.sin(a) * r, zat(ii, a))
                 for (a, r, ii) in ((a0, rad[i], i), (a1, rad[i], i), (a1, rad[i + 1], i + 1), (a0, rad[i + 1], i + 1))]
            b.mesh(q, [(0, 1, 2, 3)], col, 'M_Plain', jit=0.04)
    # its hem, down to just off the floor
    r = rad[-1]
    for j in range(seg):
        a0, a1 = 2 * math.pi * j / seg, 2 * math.pi * (j + 1) / seg
        q = [(c0.x + math.cos(a0) * r, c0.y + math.sin(a0) * r, 0.003), (c0.x + math.cos(a1) * r, c0.y + math.sin(a1) * r, 0.003),
             (c0.x + math.cos(a1) * r, c0.y + math.sin(a1) * r, zat(len(rad) - 1, a1)),
             (c0.x + math.cos(a0) * r, c0.y + math.sin(a0) * r, zat(len(rad) - 1, a0))]
        b.mesh(q, [(0, 1, 2, 3)], fur, 'M_Plain', jit=0.03)

    def present(dx, dy, yaw, size, paper, ribbon_c, lid=True, z0=0.0015):     # 1.5 mm up: on the boards, not in them
        cx, cy = c0.x + dx, c0.y + dy
        w, d, h = size
        rot = math.radians(yaw)
        ca, sa = math.cos(rot), math.sin(rot)

        def at(u, v, z):
            return (cx + u * ca - v * sa, cy + u * sa + v * ca, z0 + z)
        lid_h = 0.045 if lid else 0.0
        body_h = h - lid_h * 0.75 if lid else h
        b.box(at(0, 0, body_h / 2), (w, d, body_h), paper, 'M_Plain', rot=rot, bevel=0.004, jit=0.03)
        if lid:
            b.box(at(0, 0, h - lid_h / 2), (w + 0.012, d + 0.012, lid_h), mix(paper, srgb('#ffffff'), 0.06), 'M_Plain',
                  rot=rot, bevel=0.004, jit=0.03)
        ow, od = (w + (0.012 if lid else 0)) / 2, (d + (0.012 if lid else 0)) / 2
        rw, t = 0.024, 0.0032
        # two bands over the top (the second in two halves that meet the first, so no face lies on another) and down
        # every side
        b.box(at(0, 0, h + t / 2), (rw, 2 * od + 2 * t, t), ribbon_c, 'M_Plain', rot=rot, jit=0.0)
        half = ow + t - rw / 2
        for sgn in (-1, 1):
            b.box(at(sgn * (rw / 2 + half / 2), 0, h + t / 2), (half, rw, t), ribbon_c, 'M_Plain', rot=rot, jit=0.0)
        for sgn in (-1, 1):
            b.box(at(0, sgn * (od + t / 2), h / 2), (rw, t, h), ribbon_c, 'M_Plain', rot=rot, jit=0.0)
            b.box(at(sgn * (ow + t / 2), 0, h / 2), (t, rw, h), ribbon_c, 'M_Plain', rot=rot, jit=0.0)
            if lid:     # under the lid's rim the ribbon runs on down the box
                b.box(at(0, sgn * (d / 2 + t / 2), body_h / 2), (rw, t, body_h - 0.004), ribbon_c, 'M_Plain', rot=rot, jit=0.0)
                b.box(at(sgn * (w / 2 + t / 2), 0, body_h / 2), (t, rw, body_h - 0.004), ribbon_c, 'M_Plain', rot=rot, jit=0.0)
        # a bow: two loops and a knot
        top = at(0, 0, h + t)
        b.ico((top[0], top[1], top[2] + 0.012), 0.013, mix(ribbon_c, INK, 0.1), 'M_Plain', sub=1, scale=(1.1, 1.1, 0.8), jit=0.0)
        for sgn in (-1, 1):
            lc = at(sgn * 0.026, 0, h + t + 0.016)
            b.ico(lc, 0.022, ribbon_c, 'M_Plain', sub=1, scale=(1.25, 0.5, 0.75), jit=0.02)
        return (cx, cy, z0 + h)
    kraft, red_p, green_p = srgb('#c49a6c'), srgb('#c23b3b'), srgb('#2f6b4f')
    navy, cream_p, rose = srgb('#2e3d6b'), srgb('#f1e4c8'), srgb('#d9787f')
    r_red, gold, r_cream, silver = srgb('#b52a35'), srgb('#e2b75a'), srgb('#f6ecd8'), srgb('#d9dde3')
    present(0.3, 0.52, 20, (0.3, 0.24, 0.13), kraft, r_red)
    # (clear of the 6 mm threshold beam at the studio's edge, x 6.85)
    present(0.66, -0.22, -12, (0.2, 0.2, 0.2), red_p, gold)
    present(0.67, -0.2, 22, (0.12, 0.1, 0.08), cream_p, r_red, lid=False, z0=0.0015 + 0.2 + 0.0032 + 0.001)
    present(-0.45, 0.42, 35, (0.22, 0.16, 0.11), green_p, r_cream)
    present(-0.08, 0.6, -25, (0.15, 0.15, 0.1), navy, silver, lid=False)
    # a round hat box in rose with a cream band
    hb = Vector((c0.x - 0.62, c0.y - 0.08, 0))
    b.cyl(tuple(hb + Vector((0, 0, 0.002))), 0.1, 0.1, 0.106, rose, 'M_Plain', seg=18)                 # (base, then up)
    b.cyl(tuple(hb + Vector((0, 0, 0.104))), 0.106, 0.106, 0.034, mix(rose, srgb('#ffffff'), 0.12), 'M_Plain', seg=18)
    b.cyl(tuple(hb + Vector((0, 0, 0.05))), 0.1035, 0.1035, 0.022, r_cream, 'M_Plain', seg=18)
    b.ico(tuple(hb + Vector((0, 0, 0.146))), 0.015, r_cream, 'M_Plain', sub=1, scale=(1.4, 1.0, 0.6), jit=0.0)
    return b.build('TreeSkirt', coll)
