"""The grove tree's swing (task 27): a sturdy seat on two-strand twisted ropes, hanging from the back-right limb so it
reads to the right of the trunk from the overview, with a round knitted nest on it for Selene (task 28) and leafy
vines wound with warm string lights spiralling down both ropes.

Objects, all under Swing_Pivot (an empty at the ropes' mid-point that the site rocks gently: `sway` in its extras):
  Swing        ropes, seat, nest, vines and leaves
  Swing_Glow   the string lights' bulbs                                   glow
  Slot_selene  the centre of the nest's cushion, on top of it; +x along the seat. Task 28 curls Selene up here.
Not under the pivot: Lantern_swing, above the nest. It's the night bake's warm light on the cushion and a home for
the site's fireflies; both read its position once, so it stays put.

Everything is drawn with jit=0 or fixed colours, so the island's shared random streams aren't touched (props.swing
replays the old swing's draws).
"""
import math

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from . import terrain as T
from .util import PAL, Builder, empty, srgb

# (branch chain, t) for the two ropes: the back-right limb (props.BRANCHES[2]). The other spots tried, kept here so
# switching is two numbers: further out along the front-right limb, (0, 0.70) and (0, 0.96), which crowds the
# studio stump and crosses the trunk in the creative view; and closer in on this limb, (2, 0.42) and (2, 0.58).
ANCHORS = ((2, 0.56), (2, 0.72))
SEAT_H = 0.68            # the seat's top above the ground under it
SEAT_W, SEAT_D = 0.80, 0.50
SPLIT = 0.46             # each rope splits into a front and a back leg this far above the seat
STRAND_R = 0.019         # one strand; two of them twisted together make a rope about 7 cm across
TWIST_R = 0.014          # each strand's centre from the rope's axis
PITCH = 0.30             # one full twist of the rope
VINE_R = 0.07            # the vine winds round the rope this far from its axis
VINE_PITCH = 0.75
LIGHTS_UP = 3.6          # bulbs on the lowest few metres of each rope, below the canopy
SWAY = 0.03              # radians at full wind: the seat drifts about 0.2 m on its 6 m ropes

ROPE_A, ROPE_B = PAL['rope'], srgb('#c8ab7e')
OAT, OAT_RIB = srgb('#f0e3cb'), srgb('#e0cba8')          # the bolster's knit, in ribs
ROSE = srgb('#e8b4aa')                                  # the cushion inside it
STEM = srgb('#6f8346')
LEAVES = (srgb('#86ad62'), srgb('#6a9a50'), srgb('#9bbd6c'))
BULBS = (srgb('#ffc482'), srgb('#ffd29a'), srgb('#eeb279'))


def _perp(d):
    a = Vector((1, 0, 0)) if abs(d.x) < 0.9 else Vector((0, 1, 0))
    u = d.cross(a).normalized()
    return u, d.cross(u).normalized()


def rope(b, top, bottom, phase=0.0):
    """Two strands twisted round the line top -> bottom, in two shades of hemp so the twist reads."""
    top, bottom = Vector(top), Vector(bottom)
    d = bottom - top
    ln = d.length
    d.normalize()
    u, v = _perp(d)
    n = max(4, math.ceil(ln / (PITCH / 4)))
    for k, col in enumerate((ROPE_A, ROPE_B)):
        pts = []
        for i in range(n + 1):
            s = ln * i / n
            th = math.tau * s / PITCH + phase + k * math.pi
            pts.append(tuple(top + d * s + (u * math.cos(th) + v * math.sin(th)) * TWIST_R))
        b.tube(pts, [STRAND_R] * len(pts), col, 'M_Plain', seg=3, jit=0)


def _leaf(b, q, out, tangent, length, width, color):
    """A small closed leaf (eight triangles, so it shows from both sides) growing from q, outward and drooping."""
    ax = (out * 0.65 + tangent * 0.25 + Vector((0, 0, -0.55))).normalized()
    w = ax.cross(out).normalized()
    nrm = w.cross(ax).normalized()
    base, tip = q + ax * 0.004, q + ax * length
    mid = q + ax * length * 0.5
    s1, s2 = mid + w * width / 2, mid - w * width / 2
    up, dn = mid + nrm * width * 0.22, mid - nrm * width * 0.1
    vs = [base, s1, tip, s2, up, dn]
    faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)]
    b.mesh([tuple(p) for p in vs], faces, color, 'M_Plain', jit=0)


def vine(b, g, top, bottom, phase, lights_from):
    """A vine winding down the rope top -> bottom (vertical), a leaf every 12 cm, and a warm bulb on it every
    28 cm below `lights_from` (a height)."""
    top, bottom = Vector(top), Vector(bottom)
    ln = top.z - bottom.z
    turns = ln / VINE_PITCH
    n = max(8, math.ceil(turns * 8))
    pts = []
    for i in range(n + 1):
        s = i / n
        th = phase + math.tau * turns * s
        pts.append(top.lerp(bottom, s) + Vector((math.cos(th), math.sin(th), 0)) * VINE_R)
    b.tube([tuple(p) for p in pts], [0.012] * len(pts), STEM, 'M_Plain', seg=3, jit=0)

    def at(z):
        # on the stem's polyline (not the true helix, which bows a few mm outside the stem's chords)
        f = min(n - 1e-6, max(0.0, (top.z - z) / ln * n))
        i = int(f)
        th = phase + math.tau * turns * f / n
        out = Vector((math.cos(th), math.sin(th), 0))
        tangent = Vector((-math.sin(th), math.cos(th), 0))
        return pts[i].lerp(pts[i + 1], f - i), out, tangent

    k = 0
    z = top.z - 0.08
    while z > bottom.z + 0.05:
        q, out, tangent = at(z)
        side = 1 if k % 2 else -1
        size = 0.75 + 0.25 * ((k * 7) % 5) / 4          # a little variety, without a random stream
        _leaf(b, q, (out + tangent * side * 0.6).normalized(), tangent * side, 0.15 * size, 0.09 * size,
              LEAVES[k % len(LEAVES)])
        k += 1
        z -= 0.12
    k = 0
    z = bottom.z + 0.12
    while z < min(lights_from, top.z - 0.1):
        q, out, _ = at(z)
        g.ico(tuple(q + out * 0.014 + Vector((0, 0, -0.012))), 0.022, BULBS[k % len(BULBS)], 'M_Glow', sub=1, jit=0)
        k += 1
        z += 0.28


def seat_and_nest(b, F):
    """The seat (in F: origin at the seat's top centre, +x along it) and the round knitted bed on it."""
    hd = SEAT_D / 2
    b.box((0, 0, -0.03), (SEAT_W, SEAT_D - 0.1, 0.06), PAL['wood_light'], 'M_Wood', bevel=0.012, jit=0, mtx=F)
    for sy in (-1, 1):   # chunky front and back rails, standing a little proud of the board to hold the bed
        b.box((0, sy * (hd - 0.035), -0.03), (SEAT_W + 0.04, 0.07, 0.085), PAL['wood'], 'M_Wood', bevel=0.015, jit=0,
              mtx=F)
    # the cushion: a soft disc, slightly domed, pressed a few mm into the board
    seg, rc = 16, 0.2
    vs = [(0, 0, -0.003)] + [(math.cos(a) * rc, math.sin(a) * rc, -0.003) for a in (math.tau * i / seg for i in range(seg))]
    vs += [(math.cos(a) * (rc - 0.012), math.sin(a) * (rc - 0.012), 0.05) for a in (math.tau * i / seg for i in range(seg))]
    vs += [(0, 0, 0.066)]
    top_c = len(vs) - 1
    faces = [(0, 1 + (i + 1) % seg, 1 + i) for i in range(seg)]
    faces += [(1 + i, 1 + (i + 1) % seg, 1 + seg + (i + 1) % seg, 1 + seg + i) for i in range(seg)]
    faces += [(1 + seg + i, 1 + seg + (i + 1) % seg, top_c) for i in range(seg)]
    b.mesh(vs, faces, ROSE, 'M_Plain', mtx=F, jit=0)
    # the bolster: a squashed torus knitted in ribs, round the cushion
    R, r, nu, nv = 0.21, 0.068, 20, 7
    tv = []
    for i in range(nu):
        a = math.tau * i / nu
        for j in range(nv):
            c = math.tau * j / nv
            rr = R + r * math.cos(c)
            tv.append((math.cos(a) * rr, math.sin(a) * rr, 0.052 + r * 0.85 * math.sin(c)))
    for rib, col in ((0, OAT), (1, OAT_RIB)):
        fs = [(i * nv + j, ((i + 1) % nu) * nv + j, ((i + 1) % nu) * nv + (j + 1) % nv, i * nv + (j + 1) % nv)
              for i in range(rib, nu, 2) for j in range(nv)]
        b.mesh(tv, fs, col, 'M_Plain', mtx=F, jit=0)
    return F @ Vector((0, 0, 0.066))


def grove_swing(coll, anchors):
    """Build the swing from two anchor points (world, on the branch's centre line): the ropes hang plumb from them."""
    a1, a2 = (Vector(a) for a in anchors)
    span = (a2 - a1).xy
    ax = Vector((span.x, span.y, 0)).normalized()
    hx = span.length / 2
    mid = (a1 + a2) / 2
    pivot = mid.copy()
    seat_z = T.height(mid.x, mid.y) + SEAT_H
    F = Matrix.Translation((mid.x, mid.y, seat_z)) @ Matrix.Rotation(math.atan2(ax.y, ax.x), 4, 'Z')
    side = F.to_3x3() @ Vector((0, 1, 0))

    # where each rope comes out of the underside of the (thick, steep) branch: the vine starts just below that
    tree = bpy.data.objects.get('Tree')
    bark = tree and BVHTree.FromPolygons([tree.matrix_world @ v.co for v in tree.data.vertices],
                                         [tuple(p.vertices) for p in tree.data.polygons])

    def emerges(a):
        hit = bark.ray_cast(a, Vector((0, 0, -1)), 3.0)[0] if bark else None
        return hit.z if hit else a.z - 0.5

    b, g = Builder(), Builder()
    slot = seat_and_nest(b, F)
    for k, a in enumerate((a1, a2)):
        split = Vector((a.x, a.y, seat_z + SPLIT))
        rope(b, a, split, phase=k * 1.3)
        b.ico(tuple(split), 0.042, ROPE_B, 'M_Plain', sub=1, jit=0)          # the knot where it splits
        for sy in (-1, 1):
            foot = Vector((a.x, a.y, seat_z)) + side * sy * (SEAT_D / 2 - 0.035)
            rope(b, split, foot, phase=0.7 * sy)
        vine(b, g, Vector((a.x, a.y, emerges(a) - 0.12)), split + Vector((0, 0, 0.06)), phase=k * math.pi,
             lights_from=seat_z + LIGHTS_UP)

    holder = empty('Swing_Pivot', coll, tuple(pivot), extras={'sway': SWAY})
    for part in (b.build('Swing', coll, origin=tuple(pivot)),
                 g.build('Swing_Glow', coll, origin=tuple(pivot), extras={'glow': 1})):
        part.parent = holder
        part.location = (0, 0, 0)
    e = empty('Slot_selene', coll, tuple(slot - pivot), parent=holder)
    e.rotation_euler = F.to_euler()
    empty('Lantern_swing', coll, tuple(F @ Vector((0, 0, 0.95))))
    return holder
