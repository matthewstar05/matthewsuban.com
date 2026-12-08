"""The cottage's interior (tasks 37 and 46): three rooms in a row, opened up like a dollhouse.

Room space: Blender units, Z up, the floor at z = 0. -X is the back wall (one wall the length of the house), +X the
open front, where the camera stands; the roof is open too. The rooms run along Y, joined by passages:

  the studio      y -6.25 .. -2.3    the lifting setup, a mirror, a banner          (a timber arch to the hearth)
  the hearth      y -2.15 ..  2.15   the original room: fire, books, chair, desk     (a stone doorway to the apothecary)
  the apothecary  y  2.3  ..  6.1    the fragrance cabinet, a perfumer's table, herbs and the gramophone

Like the Serenitea Pot, it is bigger inside than the cottage on the island: the hearth keeps the island cottage's
footprint (3.6 m deep, 4.6 m wide, its tall gables), and the two side rooms are lower-gabled additions.

Collections: 'Room' (baked, exported), 'Windows' (the glass: the sky shows through it at runtime, exported unbaked).
Empties carry what the runtime hangs things on: Fire, Purr, View_<room> / Look_<room> (whole house: View_room),
Focus_<id> / FocusLook_<id> for each thing you can click, and Light_* (bake-only lamps; `watts` in their extras).
Meshes named Passage_* carry a `passage` extra: the room that clicking them leads to.

Every wooden face also records its grain direction (the 'Grain' attribute) for the cottage's wood material
(build_cottage.py), so boards, beams and posts bake with grain running along their length.
"""
import math
import random

from mathutils import Matrix, Vector

from .util import PAL, Builder, empty, mix, srgb

R = math.radians
RNG = random.Random(37)

D, W = 3.6, 4.6                # the hearth: as props.cottage outside
T = 0.15                       # wall thickness
XI, YI = D / 2 - T, W / 2 - T  # inner faces of the hearth: x = -1.65 (back), y = +-2.15
XO, YO = D / 2, W / 2
SLOPE = 1.187                  # the roof's pitch (props.cottage: eave 2.15 at x = -2.35, peak 4.94 at x = 0)
PEAK = 4.74                    # the ceiling boards' underside at the ridge


def ceil_z(x):
    """Underside of the hearth's ceiling at x (the roof itself is cut away; its pitch still shapes the gables)."""
    return PEAK - SLOPE * abs(x)


HW = ceil_z(XI)                # the back wall's height: 2.78
PLATE = 2.58                   # the back wall's top plate
GIRT = 2.62                    # the tie beam across each gable

# the rooms along Y (inner faces); the partitions are the hearth's gables
S0, S1 = -6.25, -2.3           # studio
A0, A1 = 2.3, 6.1              # apothecary
Y_MIN, Y_MAX = S0 - T, A1 + T  # the end walls' outer faces
SIDE_PEAK = 4.2                # the side rooms' gables, lower than the hearth's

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
BOOKS = [srgb(c) for c in ('#c8704f', '#6fa9a6', '#d9a441', '#9db896', '#e7a3a4', '#7f8fc4', '#b5654f', '#efd7a8',
                           '#5e8f87', '#a77eaa', '#d98b5f', '#8fae6b', '#f0c9a0', '#4f6a8f')]
LEAF = srgb('#6f9e5c')
LEAF_D = srgb('#527f4b')
POT = PAL['roof_dark']
BUMPER = {'red': srgb('#c96a5d'), 'blue': srgb('#6489c4'), 'yellow': srgb('#e1b14e'), 'green': srgb('#71a26c'),
          'grey': srgb('#77727f')}


class CB(Builder):
    """A Builder that also records each face's grain direction (the 'Grain' attribute the cottage's wood reads):
    a box's grain runs along its longest side, a cylinder's along its axis, anything else has none (0, 0, 0)."""

    def __init__(self):
        super().__init__()
        self.grain = self.bm.loops.layers.float_color.new('Grain')
        self.g = None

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

    def beam(self, p0, p1, w, h, color, mat='M_Plain', mtx=None, up=(0, 0, 1), jit=0.05, bevel=0.0):
        return super().beam(p0, p1, w, h, color, mat, mtx, up, jit, bevel)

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


# ---------------------------------------------------------------------------------------------------- frames

def frame_x(sign, w0=0.0):
    """A wall frame on the x = sign * XI face: u along +Y, v up, w out through the wall."""
    return Matrix(((0, 0, sign, sign * (XI + w0)), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def frame_y(y_inner, out):
    """A wall across the house whose room-side face is y = y_inner: u along +X, v up, w through it (out: +1 or -1)."""
    return Matrix(((1, 0, 0, 0), (0, 0, out, y_inner), (0, 1, 0, 0), (0, 0, 0, 1)))


BACK = frame_x(-1)


def rect(u0, u1, v0, v1):
    return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


def arc(cu, cv, r, a0, a1, seg):
    return [(cu + math.cos(a0 + (a1 - a0) * k / seg) * r, cv + math.sin(a0 + (a1 - a0) * k / seg) * r)
            for k in range(seg + 1)]


def hearth_gable(u):
    return ceil_z(u) + 0.14


def side_gable(u):
    return SIDE_PEAK - (SIDE_PEAK - hearth_gable(XO)) * abs(u) / XO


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


# ---------------------------------------------------------------------------------------------------- walls

def cut_wall(b, F, u0, u1, top, openings=(), cuts=(), color=PLASTER, mat='M_CottagePlaster', depth=T):
    """A wall in frame F from u0 to u1, v from 0 to top(u), with openings through it: dicts of u (centre), w (width),
    v0 (sill), v1 (top of the straight sides) and arch (a round top on v1). `cuts`: extra u's where the top bends."""
    us = {u0, u1, *cuts}
    for o in openings:
        us |= {o['u'] - o['w'] / 2, o['u'] + o['w'] / 2}
    us = sorted(u for u in us if u0 <= u <= u1)
    for ua, ub in zip(us, us[1:]):
        if ub - ua < 1e-6:
            continue
        o = next((o for o in openings if o['u'] - o['w'] / 2 - 1e-6 <= ua and ub <= o['u'] + o['w'] / 2 + 1e-6), None)
        if o is None:
            b.extrude([(ua, 0), (ub, 0), (ub, top(ub)), (ua, top(ua))], depth, color, mat, frame=F, jit=0)
            continue
        if o['v0'] > 0:
            b.extrude(rect(ua, ub, 0, o['v0']), depth, color, mat, frame=F, jit=0)
        if o.get('arch'):
            r = o['w'] / 2
            ta = math.acos(max(-1.0, min(1.0, (ua - o['u']) / r)))
            tb = math.acos(max(-1.0, min(1.0, (ub - o['u']) / r)))
            n = max(2, int(math.ceil(40 * (ta - tb) / math.pi)))
            bottom = [(o['u'] + math.cos(ta + (tb - ta) * k / n) * r,
                       o['v1'] + math.sin(ta + (tb - ta) * k / n) * r) for k in range(n + 1)]
            bottom[0], bottom[-1] = (ua, bottom[0][1]), (ub, bottom[-1][1])
        else:
            bottom = [(ua, o['v1']), (ub, o['v1'])]
        b.extrude(bottom + [(ub, top(ub)), (ua, top(ua))], depth, color, mat, frame=F, jit=0)


def wainscot(t, F, u0, u1, gaps, rng, rail=True, skirt_gaps=None):
    """Beadboard under a chair rail, and a skirting board, on the wall in frame F from u0 to u1, except over `gaps`
    (the skirting skips `skirt_gaps` instead, when given)."""
    for a, c in spans_minus(u0, u1, gaps if skirt_gaps is None else skirt_gaps):
        t.box(((a + c) / 2, 0.065, -0.016), (c - a, 0.13, 0.03), BEAM_D, 'M_Wood', jit=0.02, mtx=F)
    for a, c in spans_minus(u0, u1, gaps):
        if rail:
            t.box(((a + c) / 2, 0.95, -0.021), (c - a, 0.055, 0.04), BEAM, 'M_Wood', bevel=0.006, jit=0.02, mtx=F)
        n = max(1, round((c - a) / 0.105))
        bw = (c - a) / n
        top = 0.93 if rail else 0.9
        for k in range(n):
            col = mix(PANEL, PANEL_D, rng.random() * 0.7)
            t.box((a + (k + 0.5) * bw, (0.135 + top) / 2, -0.0075), (bw - 0.007, top - 0.135, 0.013), col, 'M_Wood',
                  jit=0.02, mtx=F)


def posts(t, F, us, v0, v1, d=0.036, w=0.12):
    for u in us:
        t.box((u, (v0 + v1) / 2, -d / 2 - 0.001), (w, v1 - v0, d), BEAM, 'M_Wood', bevel=0.006, jit=0.03, mtx=F)


def gable_timber(t, F, top, king=True, u_back=-XI, u_front=XO - 0.12):
    """A tie beam across a gable at GIRT, rafters under its slopes, and a king post with two raking struts."""
    t.box(((u_back + u_front) / 2, GIRT, -0.026), (u_front - u_back, 0.12, 0.05), BEAM, 'M_Wood', bevel=0.008, mtx=F)
    for ua, w in ((u_back + 0.06, -0.028), (u_front - 0.02, -0.031)):
        t.beam((ua, top(ua) - 0.1, w), (0, top(0) - 0.1, w), 0.11, 0.05, BEAM, 'M_Wood', mtx=F, bevel=0.006)
    if king:
        k0, k1 = GIRT + 0.06, top(0) - 0.1
        t.box((0, (k0 + k1) / 2, -0.031), (0.12, k1 - k0, 0.058), BEAM, 'M_Wood', bevel=0.006, mtx=F)
        for s in (-1, 1):
            u = s * 0.85
            t.beam((s * 0.05, GIRT + 0.2, -0.025), (u, top(u) - 0.16, -0.025), 0.09, 0.044, BEAM, 'M_Wood', mtx=F)


def front_post(t, F, top):
    """The timber that finishes a cross wall at the open front, wrapping both faces."""
    h = top(XO) - 0.02
    t.box((XO - 0.06, h / 2, T / 2), (0.12, h, T + 0.07), BEAM, 'M_Wood', bevel=0.01, jit=0.02, mtx=F)


def casing(t, gl, F, u, v, w, h, sill=True):
    """A window: deep casings, mullions, a sill, and the glass (exported unbaked: the sky shows in it)."""
    for s in (-1, 1):
        t.box((u + s * (w / 2 + 0.029), v, T / 2), (0.07, h + 0.128, T + 0.05), WOOD, 'M_Wood', jit=0.02, mtx=F)
        t.box((u, v + s * (h / 2 + 0.029), T / 2), (w - 0.014, 0.07, T + 0.048), WOOD, 'M_Wood', jit=0.02, mtx=F)
    t.box((u, v, T / 2), (0.035, h, 0.035), WOOD_D, 'M_Wood', mtx=F)
    t.box((u, v, T / 2), (w, 0.035, 0.035), WOOD_D, 'M_Wood', mtx=F)
    if sill:
        t.box((u, v - h / 2 - 0.05, -0.06), (w + 0.24, 0.05, 0.16), WOOD_L, 'M_Wood', jit=0.02, mtx=F)
    gl.extrude(rect(u - w / 2, u + w / 2, v - h / 2, v + h / 2), 0.02, srgb('#cfe3f3'), 'M_Sky',
               frame=F @ Matrix.Translation((0, 0, T / 2 - 0.01)), jit=0)


def round_window(t, gl, F, u, v, r=0.2):
    """A little round pane high in a gable, set on the wall (its glass shows the sky)."""
    Fv = F @ Matrix.Translation((u, v, 0))
    t.ring(r + 0.07, r, 0.06, WOOD, 'M_Wood', seg=20, frame=Fv @ Matrix.Translation((0, 0, -0.055)))
    for a in (0, math.pi / 2):
        t.box((0, 0, -0.03), (2 * r, 0.03, 0.03), WOOD_D, 'M_Wood', rot=a, mtx=Fv)
    gl.extrude([(math.cos(a) * r, math.sin(a) * r) for a in (2 * math.pi * k / 20 for k in range(20))],
               0.01, srgb('#cfe3f3'), 'M_Sky', frame=Fv @ Matrix.Translation((0, 0, -0.022)), jit=0)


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


def walls(coll, win_coll):
    b, t, gl = CB(), CB(), CB()      # plaster; timber and panelling; window glass
    rng = random.Random(46)

    # ---- the back wall, the whole length of the house, a window in each room
    win = [dict(u=-5.5, w=0.7, v0=1.2, v1=2.0), dict(u=0.0, w=0.7, v0=1.2, v1=2.0), dict(u=5.76, w=0.44, v0=1.25, v1=2.05)]
    cut_wall(b, BACK, Y_MIN, Y_MAX, lambda u: HW, win)
    joins = [(-2.31, -2.14), (2.14, 2.31)]                        # where the partitions meet it
    wainscot(t, BACK, S0, A1, joins + [(1.17, 2.14)], rng)         # (not behind the fireplace)
    posts(t, BACK, (-5.0, -3.62, -2.37, -0.64, 0.64, 2.37, 3.1, 5.36), 0.978, PLATE - 0.06)
    for a, c in spans_minus(S0, A1, joins + [(1.28, 2.14)]):     # (the plate runs into the chimney breast)
        t.box(((a + c) / 2, PLATE, -0.026), (c - a, 0.12, 0.05), BEAM, 'M_Wood', bevel=0.008, mtx=BACK)
    for o in win:
        casing(t, gl, BACK, o['u'], (o['v0'] + o['v1']) / 2, o['w'], o['v1'] - o['v0'])

    # ---- the partitions: the hearth's gables. A broad timber arch to the studio, a stone doorway to the apothecary
    arch1 = dict(u=0.2, w=2.1, v0=0.0, v1=1.3, arch=True)      # its keystone stops just under the tie beam
    door2 = dict(u=0.04, w=0.74, v0=0.0, v1=1.72, arch=True)   # between the mantel's end and the desk
    for y_in, out, opening in ((-YI, -1, arch1), (YI, 1, door2)):
        F = frame_y(y_in, out)
        cut_wall(b, F, -XI, XO - 0.12, hearth_gable, [opening], cuts=(0.0,))
        front_post(t, F, hearth_gable)
    # ---- the end walls: lower gables; a mirror on the studio's, an arched window on the apothecary's
    win_a = dict(u=-0.55, w=0.72, v0=0.85, v1=1.75, arch=True)
    cut_wall(b, frame_y(S0, -1), -XI, XO - 0.12, side_gable, cuts=(0.0,))
    front_post(t, frame_y(S0, -1), side_gable)
    cut_wall(b, frame_y(A1, 1), -XI, XO - 0.12, side_gable, [win_a], cuts=(0.0,))
    front_post(t, frame_y(A1, 1), side_gable)

    # ---- timber on every room-side face of the cross walls
    faces = [
        # frame, gable top, wainscot gaps, posts, king post
        # frame, gable top, wainscot gaps, posts, king post, skirting gaps
        (frame_y(S0, -1), side_gable, [(-1.33, 0.41)], (-XI + 0.07,), False, []),                # studio end (mirror)
        (frame_y(S1, 1), hearth_gable, [(-1.01, 1.41)], (-XI + 0.07, -1.22), True, None),       # studio side of the arch
        (frame_y(-YI, -1), hearth_gable, [(-1.01, 1.41)], (-1.22,), True, None),                # hearth side of the arch
        (frame_y(YI, 1), hearth_gable, [(-XI, 0.61)], (0.75,), True, None),                     # hearth side of the door
        (frame_y(A0, -1), hearth_gable, [(-0.53, 0.61)], (-XI + 0.07, -0.8, 0.75), True, None),  # apothecary side of it
        (frame_y(A1, 1), side_gable, [(-1.02, -0.08)], (-XI + 0.07, 0.75), False, None),       # apothecary end
    ]
    for F, top, gaps, us, king, skirt in faces:
        wainscot(t, F, -XI + 0.001, XO - 0.121, gaps, rng, skirt_gaps=skirt)
        posts(t, F, us, 0.978, GIRT - 0.06)
        gable_timber(t, F, top, king=king)
    casing_arch(t, gl, frame_y(A1, 1), win_a)
    round_window(t, gl, frame_y(S0, -1), 0.0, 3.45)
    round_window(t, gl, frame_y(A1, 1), 0.0, 3.42)

    b.build('Room_Shell', coll, weld=False)
    t.build('Room_Timber', coll, weld=False)
    g = gl.build('Windows', win_coll, extras={'window': 1})
    g.visible_shadow = False
    passages(coll, arch1, door2)


def casing_arch(t, gl, F, o):
    """The apothecary's arched window: jambs, a ring of timber voussoirs, glazing bars and a deep sill."""
    r = o['w'] / 2
    for s in (-1, 1):
        t.box((o['u'] + s * (r + 0.029), (o['v0'] + o['v1']) / 2, T / 2), (0.07, o['v1'] - o['v0'], T + 0.05), WOOD,
              'M_Wood', jit=0.02, mtx=F)
    voussoirs(t, F, o['u'], o['v1'], r - 0.006, r + 0.069, -0.025, T + 0.025, 9, WOOD, 'M_Wood', gap=0.003)
    t.box((o['u'], o['v0'] - 0.035, -0.04), (o['w'] + 0.26, 0.05, 0.2), WOOD_L, 'M_Wood', jit=0.02, mtx=F)
    t.box((o['u'], (o['v0'] + o['v1'] + r) / 2, T / 2), (0.03, o['v1'] + r - o['v0'], 0.03), WOOD_D, 'M_Wood', mtx=F)
    for v in (o['v0'] + 0.32, o['v0'] + 0.64, o['v1']):
        t.box((o['u'], v, T / 2), (o['w'], 0.03, 0.03), WOOD_D, 'M_Wood', mtx=F)
    pane = [(o['u'] - r, o['v0']), (o['u'] + r, o['v0'])] + arc(o['u'], o['v1'], r, 0, math.pi, 16)[:-1] + \
        [(o['u'] - r, o['v1'])]
    gl.extrude(pane, 0.02, srgb('#cfe3f3'), 'M_Sky', frame=F @ Matrix.Translation((0, 0, T / 2 - 0.01)), jit=0)


def passages(coll, arch1, door2):
    """The trims round the two openings, one object per face, each leading to the room on its far side."""
    rng = random.Random(7)
    # the studio arch: timber jambs on plinth blocks, a ring of oak voussoirs with a keystone, a lined soffit
    r1 = arch1['w'] / 2
    for y_in, out, to, name in ((-YI, -1, 'studio', 'HearthToStudio'), (S1, 1, 'hearth', 'StudioToHearth')):
        F = frame_y(y_in, out)
        p = CB()
        for s in (-1, 1):
            u = arch1['u'] + s * (r1 + 0.065)
            p.box((u, arch1['v1'] / 2, -0.021), (0.13, arch1['v1'], 0.04), BEAM, 'M_Wood', bevel=0.006, mtx=F)
            p.box((u, 0.11, -0.03), (0.17, 0.22, 0.058), BEAM_D, 'M_Wood', bevel=0.008, mtx=F)
            p.box((u, arch1['v1'] - 0.032, -0.032), (0.17, 0.06, 0.06), BEAM_D, 'M_Wood', bevel=0.006, mtx=F)
        voussoirs(p, F, arch1['u'], arch1['v1'], r1, r1 + 0.13, -0.042, -0.001, 15, BEAM, 'M_Wood', gap=0.004, key=0.05)
        if to == 'studio':
            voussoirs(p, F, arch1['u'], arch1['v1'], r1 - 0.026, r1 - 0.004, -0.02, T + 0.02, 24, WOOD, 'M_Wood', gap=0.002)
            for s in (-1, 1):
                p.box((arch1['u'] + s * (r1 - 0.015), arch1['v1'] / 2, T / 2), (0.022, arch1['v1'], T + 0.04), WOOD,
                      'M_Wood', mtx=F)
        p.build(f'Passage_{name}', coll, weld=False, extras={'passage': to})
    # the apothecary door: dressed stone quoins, voussoirs and a keystone, a stone threshold
    r2 = door2['w'] / 2
    for y_in, out, to, name in ((YI, 1, 'apothecary', 'HearthToApothecary'), (A0, -1, 'hearth', 'ApothecaryToHearth')):
        F = frame_y(y_in, out)
        p = CB()
        v = 0.0
        k = 0
        while v < door2['v1'] - 0.05:
            h = min(0.29, door2['v1'] - v)
            for s in (-1, 1):
                wid = 0.2 if (k + (s > 0)) % 2 else 0.14
                u = door2['u'] + s * (r2 + wid / 2)
                p.box((u, v + h / 2, -0.016), (wid - 0.012, h - 0.012, 0.032), mix(STONE_W, STONE_D, rng.random() * 0.5),
                      'M_Stone', bevel=0.008, jit=0.03, mtx=F)
            v += h
            k += 1
        voussoirs(p, F, door2['u'], door2['v1'], r2, r2 + 0.17, -0.032, -0.001, 9, STONE_W, 'M_Stone', gap=0.006,
                  key=0.06, rng=rng)
        if to == 'apothecary':
            p.box((door2['u'], 0.012, T / 2), (door2['w'] + 0.06, 0.024, T + 0.12), STONE, 'M_Stone', bevel=0.006, mtx=F)
            voussoirs(p, F, door2['u'], door2['v1'], r2 - 0.02, r2 - 0.004, -0.01, T + 0.01, 16, STONE_W, 'M_Stone',
                      gap=0.002)
            for s in (-1, 1):
                p.box((door2['u'] + s * (r2 - 0.012), 0.024 + (door2['v1'] - 0.024) / 2, T / 2),
                      (0.016, door2['v1'] - 0.024, T + 0.02), STONE_W, 'M_Stone', mtx=F)
        p.build(f'Passage_{name}', coll, weld=False, extras={'passage': to})


# ---------------------------------------------------------------------------------------------------- floors

def floors(coll):
    b = CB()
    rng = random.Random(371)
    # under it all: the joists, a timber rim at the open front and the ends, and the stone footing
    b.box((-0.08, (S0 + A1) / 2, -0.17), (D - 0.16 - 0.0, A1 - S0 - 0.02, 0.27), WOOD_D, 'M_Wood', jit=0)
    b.box((XO - 0.08, (Y_MIN + Y_MAX) / 2, -0.168), (0.16, Y_MAX - Y_MIN, 0.266), BEAM, 'M_Wood', bevel=0.01, jit=0.02)
    for y0, y1 in ((Y_MIN, S0 - 0.01), (A1 + 0.01, Y_MAX)):
        b.box((-0.08, (y0 + y1) / 2, -0.168), (D - 0.16, y1 - y0, 0.266), BEAM, 'M_Wood', jit=0.02)
    b.box((-0.03, (Y_MIN + Y_MAX) / 2, -0.5), (D - 0.2, Y_MAX - Y_MIN - 0.14, 0.38), STONE_D, 'M_Stone', jit=0)
    # dressed stones along the front and round the ends
    y = Y_MIN + 0.02
    while y < Y_MAX - 0.1:
        w = min(rng.uniform(0.34, 0.62), Y_MAX - 0.02 - y)
        h = rng.uniform(0.33, 0.37)
        b.box((XO - 0.2, y + w / 2, -0.302 - h / 2), (0.3, w - 0.025, h), mix(STONE, STONE_D, 0.35 + rng.random() * 0.65),
              'M_Stone', bevel=0.025, jit=0.04)
        y += w
    for ye, s in ((Y_MIN + 0.15, 1), (Y_MAX - 0.15, -1)):
        x = -XO + 0.05
        while x < XO - 0.36:
            w = min(rng.uniform(0.32, 0.55), XO - 0.35 - x)
            h = rng.uniform(0.33, 0.37)
            b.box((x + w / 2, ye, -0.302 - h / 2), (w - 0.025, 0.3, h), mix(STONE, STONE_D, 0.35 + rng.random() * 0.65),
                  'M_Stone', bevel=0.025, jit=0.04)
            x += w

    # the hearth: boards running toward the open side, butt joints staggered
    def boards_x(y0, y1, n, c0, c1):
        bw = (y1 - y0) / n
        for k in range(n):
            yc = y0 + (k + 0.5) * bw
            xs = sorted({-XO, XO, *(rng.uniform(-1.4, 1.5) for _ in range(rng.choice((1, 1, 2))))})
            xs = [x for i, x in enumerate(xs) if i == 0 or x - xs[i - 1] > 0.4 or x == XO]
            for xa, xb in zip(xs, xs[1:]):
                b.box(((xa + xb) / 2, yc, -0.012), (xb - xa - 0.004, bw - 0.005, 0.024),
                      mix(c0, c1, rng.random() * 0.85), 'M_Wood', jit=0.03)
    boards_x(-2.225, 2.225, 30, FLOOR, FLOOR_D)
    # the studio: wider, greyer boards running the length of the house
    n = 20
    bw = D / n
    for k in range(n):
        xc = -XO + (k + 0.5) * bw
        ys = sorted({Y_MIN, -2.225, *(rng.uniform(-5.9, -2.6) for _ in range(rng.choice((1, 2))))})
        ys = [y for i, y in enumerate(ys) if i == 0 or y - ys[i - 1] > 0.5 or y == -2.225]
        for ya, yb in zip(ys, ys[1:]):
            b.box((xc, (ya + yb) / 2, -0.012), (bw - 0.005, yb - ya - 0.004, 0.024), mix(FLOOR_S, FLOOR_S2, rng.random()),
                  'M_Wood', jit=0.03)
    # the apothecary: herringbone parquet in a two-board border
    fx0, fx1, fy0, fy1 = -XI + 0.2, XO - 0.21, 2.225 + 0.2, Y_MAX - 0.36
    for (x0, x1, y0, y1) in ((-XO, fx0, 2.225, Y_MAX), (fx1, XO, 2.225, Y_MAX),
                             (fx0, fx1, 2.225, fy0), (fx0, fx1, fy1, Y_MAX)):
        along_y = (y1 - y0) > (x1 - x0)
        nb = 2
        for k in range(nb):
            if along_y:
                xa, xb = x0 + (x1 - x0) * k / nb, x0 + (x1 - x0) * (k + 1) / nb
                b.box(((xa + xb) / 2, (y0 + y1) / 2, -0.012), (xb - xa - 0.005, y1 - y0 - 0.004, 0.024),
                      mix(PARQ_D, BEAM, 0.25 + rng.random() * 0.2), 'M_Wood', jit=0.03)
            else:
                ya, yb = y0 + (y1 - y0) * k / nb, y0 + (y1 - y0) * (k + 1) / nb
                b.box(((x0 + x1) / 2, (ya + yb) / 2, -0.012), (x1 - x0 - 0.004, yb - ya - 0.005, 0.024),
                      mix(PARQ_D, BEAM, 0.25 + rng.random() * 0.2), 'M_Wood', jit=0.03)
    L, w = 0.36, 0.09
    cx, cy = (fx0 + fx1) / 2, (fy0 + fy1) / 2
    rot = Matrix.Rotation(R(45), 2)
    for i in range(-60, 61):
        for j in range(-10, 11):
            px, py = i * w - j * L, i * w + j * L
            for (ox, oy, sx, sy, gdir) in ((px, py, L, w, (1, 0)), (px + L, py - (L - w), w, L, (0, 1))):
                corners = [(ox + 0.002, oy + 0.002), (ox + sx - 0.002, oy + 0.002), (ox + sx - 0.002, oy + sy - 0.002),
                           (ox + 0.002, oy + sy - 0.002)]
                pts = [rot @ Vector(c) for c in corners]
                pts = [(cx + p.x, cy + p.y) for p in pts]
                if max(p[0] for p in pts) < fx0 or min(p[0] for p in pts) > fx1 or \
                        max(p[1] for p in pts) < fy0 or min(p[1] for p in pts) > fy1:
                    continue
                poly = clip_poly(pts, fx0, fx1, fy0, fy1)
                if len(poly) < 3:
                    continue
                area = 0.5 * abs(sum(poly[k][0] * poly[k - 1][1] - poly[k - 1][0] * poly[k][1] for k in range(len(poly))))
                if area < 2e-4:
                    continue
                g = rot @ Vector(gdir)
                b.g = (g.x, g.y, 0.0)
                b.extrude(poly, 0.024, mix(PARQ, PARQ_D, rng.random() * 0.8), 'M_Wood',
                          frame=Matrix.Translation((0, 0, -0.024)), jit=0.03)
                b.g = None
    b.build('Room_Floor', coll, weld=False)


# ---------------------------------------------------------------------------------------------------- the hearth

def sconce(b, g, F, u, v):
    b.box((u, v, -0.012), (0.12, 0.2, 0.024), BEAM, 'M_Wood', mtx=F)
    b.beam((u, v - 0.02, -0.02), (u, v - 0.02, -0.16), 0.02, 0.02, INK, mtx=F)
    g.cyl((0, 0, 0), 0.07, 0.04, 0.12, srgb('#ffd79a'), 'M_Glow', seg=10, jit=0,
          mtx=F @ Matrix.Translation((u, v + 0.02, -0.18)) @ Matrix.Rotation(R(-90), 4, 'X'))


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
    b.ring(0.025, 0.014, 0.01, IRON, seg=8, frame=Matrix.Translation(top + Vector((0, 0, 0.0))) @ Matrix.Rotation(R(90), 4, 'X'))
    return c


def wall_lantern(b, g, F, u, v, reach=0.32):
    """An iron bracket from the wall in frame F, a lantern hanging off its end. Returns the lantern's centre."""
    p0 = F @ Vector((u, v, -0.01))
    p1 = F @ Vector((u, v, -reach))
    b.box((u, v - 0.06, -0.012), (0.1, 0.22, 0.024), BEAM_D, 'M_Wood', mtx=F)
    b.beam(p0, p1, 0.022, 0.022, IRON, jit=0)
    b.beam(F @ Vector((u, v - 0.16, -0.01)), F @ Vector((u, v, -reach * 0.7)), 0.016, 0.016, IRON, jit=0)
    return lantern(b, g, p1 - Vector((0, 0, 0.03)))


def fireplace(coll):
    """A corner hearth under the chimney (props.cottage puts it at (-0.75, 1.35)): stone below, plaster above."""
    b, g, e = CB(), CB(), CB()
    corner = Vector((-XI, YI, 0))
    a = 0.95
    A, B = Vector((-XI, YI - a, 0)), Vector((-XI + a, YI, 0))
    C = (A + B) / 2
    nrm = Vector((1, -1, 0)).normalized()
    tng = Vector((1, 1, 0)).normalized()
    half = (B - A).length / 2
    F = Matrix(((tng.x, 0, nrm.x, C.x), (tng.y, 0, nrm.y, C.y), (0, 1, 0, 0), (0, 0, 0, 1)))
    # upper breast: plaster, set a little back, up to the wall plate
    a2 = a - 0.1
    b.extrude([(corner.x, corner.y), (-XI, YI - a2), (-XI + a2, YI)], HW - 1.12, PLASTER, 'M_CottagePlaster',
              frame=Matrix.Translation((0, 0, 1.12)), jit=0)
    # the firebox surround: two stone jambs and an arched lintel, deep enough to meet the walls behind
    ow, spring_v, top_v = 0.38, 0.6, 1.12
    for outline in (rect(-half, -ow, 0.0, top_v), rect(ow, half, 0.0, top_v),
                    [(-ow, spring_v), *arc(0, spring_v, ow, math.pi, 0, 12), (ow, top_v), (-ow, top_v)]):
        b.extrude(outline, 0.5, STONE_W, 'M_Stone', frame=F @ Matrix.Translation((0, 0, -0.5)), jit=0.03)
    # dressed stones proud of the surround
    for v0 in (0.0, 0.27, 0.54, 0.81):
        for side in (-1, 1):
            u = side * (ow + 0.15 + RNG.uniform(-0.03, 0.03))
            w_ = RNG.uniform(0.26, 0.34)
            b.box((u, v0 + 0.13, 0.015), (w_, 0.25, 0.04), mix(STONE, STONE_D, RNG.random() * 0.7), 'M_Stone',
                  bevel=0.02, jit=0.04, mtx=F)
    for k in range(9):
        ang = math.pi * (k + 0.5) / 9
        rr = ow + 0.09
        b.box((math.cos(ang) * rr, spring_v + math.sin(ang) * rr, 0.02), (0.16, 0.2, 0.05),
              mix(STONE, STONE_D, RNG.random() * 0.6), 'M_Stone', rot=ang - math.pi / 2, bevel=0.015, jit=0.04, mtx=F)
    # the firebox: sooty back and floor
    b.box((0, 0.5, -0.47), (2 * ow + 0.04, 1.0, 0.06), SOOT, 'M_Stone', jit=0.02, mtx=F)
    b.box((0, 0.02, -0.24), (2 * ow, 0.04, 0.48), SOOT, 'M_Stone', jit=0.02, mtx=F)
    # the hearth: a raised stone slab in front
    b.extrude([(-half - 0.06, 0.0), (half + 0.06, 0.0), (half - 0.08, 0.56), (-half + 0.08, 0.56)], 0.09,
              STONE, 'M_Stone', frame=F @ Matrix.Translation((0, 0.09, 0)) @ Matrix.Rotation(R(90), 4, 'X'), jit=0.03)
    # the mantel: a chunky beam
    b.box((0, top_v + 0.07, 0.07), (2 * half + 0.16, 0.14, 0.24), BEAM, 'M_Wood', bevel=0.015, mtx=F)
    # logs on andirons, embers under them (their glow is baked into its own map: see build_cottage.py)
    for k, (u, w_, ang) in enumerate(((-0.12, -0.24, 12), (0.1, -0.22, -16), (0.0, -0.3, 3))):
        b.cyl((0, 0, 0), 0.055, 0.05, 0.5, PAL['bark'], 'M_Wood', seg=7,
              mtx=F @ Matrix.Translation((u - 0.25, 0.1 + k * 0.05, w_)) @ Matrix.Rotation(R(90 + ang), 4, 'Y'))
    for s in (-1, 1):
        b.box((s * 0.22, 0.08, -0.24), (0.025, 0.16, 0.34), INK, 'M_Wood', jit=0, mtx=F)
    for k in range(14):
        e.ico(tuple(F @ Vector((RNG.uniform(-0.25, 0.25), 0.03, RNG.uniform(-0.38, -0.1)))), RNG.uniform(0.03, 0.055),
              srgb('#ff8a3c'), 'M_Ember', sub=1, noise_amt=0.2, jit=0.15)
    # on the mantel: two candles, a little clock, a framed print, a pot of trailing ivy
    mv = top_v + 0.14
    for u in (-0.55, -0.42):
        h = 0.16 if u < -0.5 else 0.11
        b.cyl(tuple(F @ Vector((u, mv, 0.1))), 0.028, 0.028, h, CREAM, seg=8)
        g.ico(tuple(F @ Vector((u, mv + h + 0.03, 0.1))), 0.018, srgb('#ffd27a'), 'M_Glow', sub=1, scale=(1, 1, 1.7), jit=0)
    b.cyl((0, 0, 0), 0.085, 0.085, 0.05, BRASS, seg=14, mtx=F @ Matrix.Translation((0.05, mv + 0.09, 0.07)))
    b.cyl((0, 0, 0), 0.07, 0.07, 0.006, CREAM, seg=14, mtx=F @ Matrix.Translation((0.05, mv + 0.09, 0.118)))
    b.box((0.05, 0.11, 0.126), (0.008, 0.05, 0.004), INK, jit=0, mtx=F @ Matrix.Translation((0, mv + 0.09 - 0.11, 0)))
    Mp = F @ Matrix.Translation((0.38, mv, 0.04)) @ Matrix.Rotation(R(-8), 4, 'X')
    b.box((0, 0.17, 0), (0.3, 0.34, 0.025), WOOD_D, 'M_Wood', jit=0, mtx=Mp)
    b.box((0, 0.17, 0.014), (0.24, 0.28, 0.006), srgb('#a9c7d6'), jit=0, mtx=Mp)
    b.box((0, 0.11, 0.019), (0.24, 0.12, 0.006), srgb('#8fb07a'), jit=0, mtx=Mp)
    pot = F @ Vector((0.64, mv, 0.1))
    b.cyl(tuple(pot), 0.06, 0.075, 0.1, POT, 'M_Roof', seg=8)
    for k in range(5):
        tip = pot + Vector((0, 0, 0.08)) + nrm * RNG.uniform(0.13, 0.17) + tng * RNG.uniform(-0.12, 0.12)
        pts = [pot + Vector((0, 0, 0.1)), tip, tip + nrm * 0.04 + Vector((0, 0, -0.3 - k * 0.06))]
        b.tube(pts, [0.008, 0.007, 0.005], LEAF_D, seg=4)
        for t in (0.35, 0.65, 0.95):
            q = pts[1].lerp(pts[2], t)
            b.ico(tuple(q), 0.03, mix(LEAF, LEAF_D, RNG.random()), sub=1, scale=(1, 1, 0.55), jit=0.05)
    # spare logs stacked on the hearth's left end, a poker set beside it
    for k, (u, v, w_) in enumerate(((-0.5, 0.09, 0.2), (-0.5, 0.09, 0.32), (-0.5, 0.18, 0.26))):
        b.cyl((0, 0, 0), 0.05, 0.05, 0.36, PAL['bark'], 'M_Wood', seg=7,
              mtx=F @ Matrix.Translation((u - 0.18 + k * 0.03, v + 0.05, w_)) @ Matrix.Rotation(R(90 + k * 4), 4, 'Y'))
    ps = Vector((-1.5, 0.93, 0))
    b.cyl(tuple(ps), 0.08, 0.08, 0.02, INK, seg=8)
    for k, dx in enumerate((-0.03, 0.0, 0.03)):
        b.beam(ps + Vector((dx, 0, 0.02)), ps + Vector((dx * 2, 0.02, 0.62 - k * 0.04)), 0.015, 0.015, INK)
    b.build('Fireplace', coll, extras={'hotspot': 'fire'})
    g.build('Fireplace_Glow', coll, extras={'hotspot': 'fire', 'glow': 1})
    e.build('Embers', coll, extras={'hotspot': 'fire', 'ember': 1})
    fire = F @ Vector((0.0, 0.16, -0.24))
    empty('Fire', coll, tuple(fire), extras={'width': 0.5})
    empty('Light_candles', coll, tuple(F @ Vector((-0.48, mv + 0.2, 0.12))), extras={'watts': 3})
    return C, nrm


def armchair(b, M, color):
    """A fat armchair; M's +X is the way it faces."""
    b.box((0.02, 0, 0.23), (0.7, 0.78, 0.26), color, bevel=0.06, mtx=M)                      # base
    b.box((0.06, 0, 0.42), (0.62, 0.56, 0.12), mix(color, CREAM, 0.12), bevel=0.05, mtx=M)  # seat cushion
    b.box((-0.3, 0, 0.62), (0.18, 0.76, 0.68), color, bevel=0.07, mtx=M)                    # back
    for s in (-1, 1):
        b.box((0.0, s * 0.35, 0.47), (0.7, 0.14, 0.22), color, bevel=0.06, mtx=M)          # arms
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl(tuple(M @ Vector((sx * 0.28, sy * 0.32, 0.0))), 0.025, 0.02, 0.1, WOOD_D, 'M_Wood', seg=6)


def blanket(b, M):
    """A knitted throw over the chair's left arm: rows of colour."""
    for k in range(7):
        c = (ROSE, CREAM, ROSE, TEAL, ROSE, CREAM, ROSE)[k]
        u = -0.24 + k * 0.075
        b.box((u, 0.36, 0.6), (0.07, 0.2, 0.025), c, jit=0.02, mtx=M)
        b.box((u, 0.45, 0.42), (0.07, 0.022, 0.38), c, jit=0.02, mtx=M)
    for k in range(6):
        b.ico(tuple(M @ Vector((-0.22 + k * 0.09, 0.465, 0.21))), 0.018, CREAM, sub=1, jit=0)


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
        mtx = M @ Matrix.Translation((u + w / 2, -depth / 2, v)) @ Matrix.Rotation(tilt, 4, 'Y') @ Matrix.Translation((0, 0, h / 2))
        b.box((0, 0, 0), (w, depth * rng.uniform(0.7, 0.92), h), c, 'M_Plain', jit=0.04, mtx=mtx)
        if rng.random() < 0.5:   # a band on the spine
            b.box((0, depth * 0.42, h * rng.uniform(-0.3, 0.3)), (w * 1.02, 0.004, 0.018), mix(c, CREAM, 0.6), jit=0, mtx=mtx)
        u += w + (0.012 if tilt else 0.002)
        if rng.random() < 0.08:
            u += 0.06   # a gap


def bookshelf(coll):
    b = CB()
    rng = random.Random(371)
    y0, y1, depth, hgt = -2.04, -0.86, 0.34, 2.05
    M = Matrix.Translation((-XI + 0.02, y0, 0)) @ Matrix.Rotation(R(90), 4, 'Z')   # +X along the wall, -Y into the room
    L = y1 - y0
    for u in (0.0, L):
        b.box((u + (0.015 if u == 0 else -0.015), -depth / 2, hgt / 2), (0.03, depth, hgt), WOOD, 'M_Wood', jit=0.02, mtx=M)
    b.box((L / 2, -depth / 2 - 0.0, hgt + 0.015), (L + 0.08, depth + 0.05, 0.04), WOOD, 'M_Wood', jit=0.02, mtx=M)
    b.box((L / 2, -0.012, hgt / 2), (L, 0.024, hgt), WOOD_D, 'M_Wood', jit=0.02, mtx=M)
    shelves = [0.08, 0.5, 0.92, 1.34, 1.72]
    for v in shelves:
        b.box((L / 2, -depth / 2, v - 0.015), (L - 0.04, depth - 0.02, 0.03), WOOD, 'M_Wood', jit=0.02, mtx=M)
    b.box((L / 2, -depth + 0.01, 0.04), (L - 0.04, 0.02, 0.08), WOOD_D, 'M_Wood', mtx=M)
    for k, v in enumerate(shelves[:-1]):
        gap = shelves[k + 1] - v - 0.04
        if k == 2:
            books_row(b, M, 0.05, 0.62, v, depth - 0.04, rng, max_h=min(0.3, gap))
            for j in range(4):
                b.box((0.84, -depth / 2, v + 0.02 + j * 0.035), (0.24 - j * 0.02, 0.17, 0.033), rng.choice(BOOKS), jit=0.03, mtx=M)
            b.cyl(tuple(M @ Vector((1.02, -depth / 2, v))), 0.05, 0.05, 0.13, srgb('#d4e6e0'), seg=10)
        else:
            books_row(b, M, 0.05, L - 0.05, v, depth - 0.04, rng, max_h=min(0.3, gap))
    books_row(b, M, 0.05, 0.6, shelves[-1], depth - 0.04, rng, max_h=0.27)
    pot = M @ Vector((0.85, -depth / 2, hgt + 0.035))
    b.cyl(tuple(pot), 0.08, 0.1, 0.14, POT, 'M_Roof', seg=8)
    for k in range(7):
        ang = 2 * math.pi * k / 7
        tip = pot + Vector((math.cos(ang) * 0.22, math.sin(ang) * 0.18, 0.1 + RNG.uniform(-0.08, 0.15)))
        b.tube([pot + Vector((0, 0, 0.12)), tip], [0.01, 0.006], LEAF_D, seg=4)
        b.ico(tuple(tip), 0.06, mix(LEAF, LEAF_D, RNG.random()), sub=1, scale=(1.3, 0.8, 0.45), jit=0.05)
    b.box((0.3, -depth / 2, hgt + 0.1), (0.3, 0.22, 0.16), TEAL, 'M_Plain', bevel=0.01, mtx=M)
    b.build('Bookshelf', coll, extras={'hotspot': 'books'})
    return M @ Vector((L / 2, -depth / 2, 1.1))


def window_seat(coll):
    b = CB()
    y0, y1, d = -0.72, 0.72, 0.5
    b.box((-XI + d / 2, 0, 0.21), (d, y1 - y0, 0.42), WOOD_L, 'M_Wood', bevel=0.01, jit=0.02)
    for k in range(3):   # panels on the front
        y = y0 + (k + 0.5) * (y1 - y0) / 3
        b.box((-XI + d + 0.006, y, 0.21), (0.012, (y1 - y0) / 3 - 0.08, 0.28), WOOD, 'M_Wood', jit=0.02)
    b.box((-XI + d / 2, 0, 0.47), (d - 0.02, y1 - y0 - 0.02, 0.1), SAGE, bevel=0.04, jit=0.02)
    for y, c, s in ((-0.45, ROSE, 1.0), (0.42, CREAM, 0.9), (0.18, MUSTARD, 0.7)):
        b.box((-XI + 0.14, y, 0.66), (0.14 * s, 0.34 * s, 0.3 * s), c, bevel=0.06, rot=R(RNG.uniform(-12, 12)), jit=0.02)
    b.box((-XI + 0.33, -0.08, 0.535), (0.16, 0.24, 0.025), RUST, rot=R(14), jit=0)
    b.box((-XI + 0.33, -0.08, 0.55), (0.15, 0.22, 0.012), CREAM, rot=R(14), jit=0)
    b.cyl((-XI + 0.07, 0.22, 1.175), 0.04, 0.04, 0.09, srgb('#e88a6a'), seg=10)
    for s in (-1, 1):
        u = s * 0.47
        pts = [Vector((-XI + 0.06, u, 2.14)), Vector((-XI + 0.09, u - s * 0.06, 1.62)), Vector((-XI + 0.07, u + s * 0.03, 1.12))]
        b.tube(pts, [0.07, 0.04, 0.07], srgb('#e3bf93'), seg=7)
    b.beam((-XI + 0.07, -0.62, 2.18), (-XI + 0.07, 0.62, 2.18), 0.025, 0.025, BRASS)
    b.build('WindowSeat', coll, extras={'hotspot': 'window'})


def reading_corner(coll, fire_c, fire_n):
    """The armchair right of the hearth, turned half to the fire and half to the room; its lamp on a table at its
    left; the rug between it and the fire."""
    b, g = CB(), CB()
    P = Vector((0.0, 1.2, 0))
    yaw = R(-135)
    M = Matrix.Translation(P) @ Matrix.Rotation(yaw, 4, 'Z')
    armchair(b, M, MUSTARD)
    blanket(b, M)
    b.box((0.12, -0.12, 0.6), (0.09, 0.28, 0.24), SAGE, bevel=0.05, rot=0, mtx=M @ Matrix.Rotation(R(-20), 4, 'Y'))
    st = M @ Vector((-0.05, 0.62, 0))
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
    empty('Light_reading', coll, tuple(lamp + Vector((0, 0, 0.32))), extras={'watts': 32})
    r = CB()
    rc = fire_c + fire_n * 1.4
    ryaw = math.atan2(fire_n.y, fire_n.x)
    cols = (RUST, MUSTARD, CREAM, ROSE, RUST, TEAL)
    for k, c in enumerate(cols):
        s = 1.0 - k * 0.15
        r.cyl((0, 0, 0), s, s, 0.006 + k * 0.0015, c, seg=40, jit=0.0,
              mtx=Matrix.Translation((rc.x, rc.y, 0.0)) @ Matrix.Rotation(ryaw, 4, 'Z') @ Matrix.Diagonal((0.8, 0.62, 1, 1)))
    r.build('Rug', coll)
    return M, rc


def desk(coll):
    b, g, lap = CB(), CB(), CB()
    x0, x1, y_back, dep, top = 0.66, 1.48, YI, 0.58, 0.74
    yc = y_back - dep / 2
    b.box(((x0 + x1) / 2, yc, top - 0.02), (x1 - x0, dep, 0.04), WOOD, 'M_Wood', bevel=0.008, jit=0.02)
    for x in (x0 + 0.04, x1 - 0.04):
        for y in (yc - dep / 2 + 0.04, yc + dep / 2 - 0.04):
            b.box((x, y, (top - 0.04) / 2), (0.05, 0.05, top - 0.04), WOOD_D, 'M_Wood', jit=0.02)
    b.box((x1 - 0.22, yc - 0.02, top - 0.11), (0.36, dep - 0.08, 0.1), WOOD, 'M_Wood', jit=0.02)       # drawer
    b.cyl((0, 0, 0), 0.015, 0.015, 0.03, BRASS, seg=6,
          mtx=Matrix.Translation((x1 - 0.22, yc - dep / 2 + 0.03, top - 0.11)) @ Matrix.Rotation(R(90), 4, 'X'))
    # the laptop: base, keys, and the screen tipped back (it's the chat terminal, task 39)
    lx, ly = 0.95, yc - 0.02
    Ml = Matrix.Translation((lx, ly, top)) @ Matrix.Rotation(R(-8), 4, 'Z')
    lap.box((0, 0, 0.009), (0.34, 0.23, 0.018), srgb('#b9bcc6'), bevel=0.004, jit=0, mtx=Ml)
    lap.box((0, -0.02, 0.019), (0.28, 0.1, 0.003), srgb('#5b5f6b'), jit=0, mtx=Ml)
    Ms = Ml @ Matrix.Translation((0, 0.11, 0.018)) @ Matrix.Rotation(R(-14), 4, 'X')
    lap.box((0, 0.0, 0.115), (0.34, 0.012, 0.23), srgb('#b9bcc6'), bevel=0.004, jit=0, mtx=Ms)
    gscreen = CB()
    gscreen.box((0, -0.0075, 0.118), (0.3, 0.004, 0.19), srgb('#bfeee0'), 'M_Glow', jit=0, mtx=Ms)
    lap.build('Laptop', coll, extras={'hotspot': 'laptop'})
    gscreen.build('Laptop_Screen', coll, extras={'hotspot': 'laptop', 'glow': 1, 'screen': 1})
    dl = Vector((1.38, y_back - 0.12, top))
    b.cyl(tuple(dl), 0.07, 0.08, 0.025, TEAL, seg=10)
    b.beam(dl + Vector((0, 0, 0.02)), dl + Vector((-0.04, -0.02, 0.34)), 0.02, 0.02, TEAL)
    b.beam(dl + Vector((-0.04, -0.02, 0.34)), dl + Vector((-0.1, -0.14, 0.3)), 0.02, 0.02, TEAL)
    g.cyl((0, 0, 0), 0.09, 0.04, 0.11, srgb('#ffe2a8'), 'M_Glow', seg=10, jit=0,
          mtx=Matrix.Translation(dl + Vector((-0.12, -0.16, 0.2))) @ Matrix.Rotation(R(18), 4, 'X'))
    b.cyl((0.76, y_back - 0.12, top), 0.04, 0.04, 0.1, ROSE, seg=10)
    for k in range(4):
        b.beam((0.76 + RNG.uniform(-0.02, 0.02), y_back - 0.12 + RNG.uniform(-0.02, 0.02), top + 0.05),
               (0.76 + RNG.uniform(-0.06, 0.06), y_back - 0.12 + RNG.uniform(-0.05, 0.05), top + 0.2), 0.008, 0.008,
               BOOKS[k * 2])
    b.cyl((1.12, y_back - 0.1, top), 0.035, 0.04, 0.05, POT, 'M_Roof', seg=8)
    b.ico((1.12, y_back - 0.1, top + 0.1), 0.04, LEAF, sub=1, scale=(1, 1, 1.5))
    for k, (x, z, c) in enumerate(((0.95, 1.12, '#f6e27a'), (1.11, 1.18, '#f3b0b8'), (1.03, 1.0, '#b8e0d2'),
                                   (1.36, 1.08, '#f6e27a'))):
        b.box((0, 0, 0), (0.08, 0.006, 0.08), srgb(c), jit=0,
              mtx=Matrix.Translation((x, YI - 0.016, z)) @ Matrix.Rotation(R(RNG.uniform(-8, 8)), 4, 'Y'))
    Mc = Matrix.Translation((1.02, yc - 0.16, 0)) @ Matrix.Rotation(R(94), 4, 'Z')
    b.box((0, 0, 0.45), (0.42, 0.42, 0.04), WOOD, 'M_Wood', bevel=0.008, mtx=Mc)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((sx * 0.18, sy * 0.18, 0.22), (0.035, 0.035, 0.45), WOOD_D, 'M_Wood', mtx=Mc)
        b.box((-0.19, sx * 0.18, 0.7), (0.035, 0.035, 0.5), WOOD_D, 'M_Wood', mtx=Mc)
    for z in (0.62, 0.8):
        b.box((-0.19, 0, z), (0.03, 0.38, 0.05), WOOD, 'M_Wood', mtx=Mc)
    b.box((0.02, 0, 0.485), (0.36, 0.36, 0.04), ROSE, bevel=0.015, mtx=Mc)
    b.build('Desk', coll)
    g.build('DeskLamp_Glow', coll, extras={'glow': 1})
    empty('Light_desk', coll, tuple(dl + Vector((-0.12, -0.16, 0.12))), extras={'watts': 14})
    return Vector((lx, ly, top + 0.15))


def cat_bed(coll, c):
    """A round bed on the rug by the fire; the rigged cat (loaded at runtime) sleeps in it."""
    b = CB()
    b.cyl(tuple(c), 0.32, 0.34, 0.12, ROSE, seg=24)
    b.ring(0.34, 0.24, 0.1, mix(ROSE, CREAM, 0.25), 'M_Plain', seg=24, frame=Matrix.Translation(c + Vector((0, 0, 0.1))))
    b.cyl(tuple(c + Vector((0, 0, 0.1))), 0.25, 0.25, 0.04, CREAM, seg=24)
    b.build('CatBed', coll, extras={'hotspot': 'cat'})
    head = c + Vector((0.18, -0.10, 0.24))
    empty('Purr', coll, tuple(head + Vector((0, 0, 0.12))))
    return head


def tea_table(coll, at):
    """A low round table on the rug with a teapot and two cups (a nod to the Serenitea Pot)."""
    b = CB()
    at = Vector(at)
    b.cyl(tuple(at + Vector((0, 0, 0.32))), 0.27, 0.27, 0.035, WOOD, 'M_Wood', seg=24)
    b.cyl(tuple(at + Vector((0, 0, 0.305))), 0.24, 0.24, 0.016, WOOD_D, 'M_Wood', seg=24)
    for k in range(3):
        a = 2 * math.pi * k / 3 + 0.4
        p = at + Vector((math.cos(a) * 0.17, math.sin(a) * 0.17, 0))
        b.lathe(tuple(p), [(0, 0), (0.024, 0), (0.018, 0.08), (0.026, 0.16), (0.016, 0.25), (0.022, 0.31), (0, 0.31)],
                WOOD_D, 'M_Wood', seg=8)
    top = at + Vector((0, 0, 0.355))
    tp = top + Vector((0.02, 0.03, 0))
    b.lathe(tuple(tp), [(0, 0), (0.05, 0), (0.075, 0.03), (0.08, 0.06), (0.068, 0.095), (0.04, 0.11), (0.035, 0.115),
                        (0.03, 0.125), (0.012, 0.14), (0, 0.145)], CREAM, seg=16)
    b.cyl(tuple(tp + Vector((0, 0, 0.11))), 0.04, 0.04, 0.008, ROSE, seg=16)
    b.ico(tuple(tp + Vector((0, 0, 0.152))), 0.013, ROSE, sub=1)
    b.tube([tp + Vector((0.07, 0, 0.04)), tp + Vector((0.11, 0, 0.07)), tp + Vector((0.135, 0, 0.11))], [0.016, 0.011, 0.008], CREAM, seg=8)
    b.tube([tp + Vector((-0.07, 0, 0.09)), tp + Vector((-0.115, 0, 0.085)), tp + Vector((-0.12, 0, 0.05)),
            tp + Vector((-0.075, 0, 0.035))], [0.009] * 4, ROSE, seg=6, cap=True)
    for k, d in enumerate((Vector((-0.12, -0.13, 0)), Vector((0.15, -0.08, 0)))):
        c = top + d
        b.cyl(tuple(c), 0.05, 0.05, 0.006, CREAM, seg=16)
        b.lathe(tuple(c + Vector((0, 0, 0.006))), [(0, 0), (0.022, 0), (0.033, 0.035), (0.034, 0.045), (0.0, 0.045)],
                (ROSE, SAGE)[k], seg=14)
    b.build('TeaTable', coll)


def hearth_plants(coll):
    b = CB()
    pc = Vector((XI - 0.36, 0.5, 0))
    b.cyl(tuple(pc), 0.14, 0.18, 0.28, POT, 'M_Roof', seg=14)
    b.cyl(tuple(pc + Vector((0, 0, 0.28))), 0.19, 0.19, 0.035, mix(POT, CREAM, 0.2), 'M_Roof', seg=14)
    rng = random.Random(9)
    for k in range(13):
        ang = R(100 + 200 * k / 12) + rng.uniform(-0.12, 0.12)
        h = rng.uniform(0.42, 0.76)
        reach = rng.uniform(0.10, 0.26)
        stem_top = pc + Vector((math.cos(ang) * reach, math.sin(ang) * reach, h))
        b.tube([pc + Vector((0, 0, 0.26)), pc + Vector((math.cos(ang) * reach * 0.4, math.sin(ang) * reach * 0.4, h * 0.6)), stem_top],
               [0.012, 0.010, 0.007], LEAF_D, seg=5)
        for j in range(3):
            q = stem_top + Vector((math.cos(ang + j * 2.1) * 0.06, math.sin(ang + j * 2.1) * 0.06, rng.uniform(-0.05, 0.03)))
            b.ico(tuple(q), rng.uniform(0.065, 0.095), mix(LEAF, LEAF_D, rng.random()), sub=1,
                  scale=(1.35, 0.95, 0.42), noise_amt=0.12, jit=0.05)
    # an ivy pot hung from an iron bracket on the back wall, by the bookshelf
    hp = Vector((-1.24, -0.72, 1.94))
    b.beam(Vector((-XI, -0.72, 2.36)), Vector((-1.2, -0.72, 2.36)), 0.02, 0.02, IRON, jit=0)
    b.beam(Vector((-XI, -0.72, 2.18)), Vector((-1.4, -0.72, 2.36)), 0.016, 0.016, IRON, jit=0)
    for a in (0, 2.1, 4.2):
        b.beam(hp + Vector((math.cos(a) * 0.09, math.sin(a) * 0.09, 0.15)), Vector((-1.24, -0.72, 2.35)), 0.006, 0.006,
               PAL['rope'], jit=0)
    b.cyl(tuple(hp), 0.09, 0.12, 0.16, CREAM, 'M_Roof', seg=12)
    for k in range(7):
        ang = 2 * math.pi * k / 7
        p0 = hp + Vector((math.cos(ang) * 0.1, math.sin(ang) * 0.1, 0.14))
        pts = [p0, p0 + Vector((math.cos(ang) * 0.08, math.sin(ang) * 0.08, -0.12)),
               p0 + Vector((math.cos(ang) * 0.1, math.sin(ang) * 0.1, -0.35 - rng.uniform(0, 0.35)))]
        b.tube(pts, [0.006, 0.005, 0.004], LEAF_D, seg=4)
        for t in (0.25, 0.5, 0.75, 1.0):
            q = pts[1].lerp(pts[2], t) if t > 0.3 else pts[0].lerp(pts[1], t * 3)
            b.ico(tuple(q), 0.032, mix(LEAF, LEAF_D, rng.random()), sub=1, scale=(1, 1, 0.5), jit=0.04)
    b.build('Plants', coll)


def string_lights(coll):
    """Fairy lights along the back wall's top plate in the hearth and the apothecary: a cord sagging between the
    posts, warm bulbs on it."""
    cord, g = CB(), CB()
    runs = [(-2.1, -0.64), (-0.64, 0.64), (0.64, 1.26), (2.43, 3.1), (3.1, 5.36), (5.36, 6.04)]
    bulbs = []
    x = -XI + 0.07
    z = PLATE - 0.08
    for a, c in runs:
        n = 14
        pts = [Vector((x, a + (c - a) * k / n, z - 0.11 * math.sin(math.pi * k / n))) for k in range(n + 1)]
        cord.tube(pts, [0.005] * len(pts), INK, seg=4, cap=False)
        for k in range(2, n - 1, 3):
            q = pts[k] - Vector((0, 0, 0.025))
            cols = ('#ffd88a', '#ffc27a', '#ffe7b0', '#ffb3a0')
            g.ico(tuple(q), 0.02, srgb(cols[(k // 3 + len(bulbs)) % 4]), 'M_Glow', sub=1, scale=(1, 1, 1.25), jit=0)
            bulbs.append(q)
    cord.build('StringLights', coll)
    g.build('StringLights_Glow', coll, extras={'glow': 1, 'twinkle': 1})
    for k, q in enumerate(bulbs[::4]):
        empty(f'Light_bulb_{k}', coll, tuple(q), extras={'watts': 2.5})


DOOR_Y = -1.33      # the front door's centre: the hearth's front-left corner, clear of the fire and the window seat


def front_door(coll):
    """The way back out: the cottage's own door, freestanding at the open front in a timber portal (tasks 40, 45)."""
    b, g = CB(), CB()
    Ff = frame_x(1)
    du, dw, spring = DOOR_Y, 1.0, 1.5
    door = CB()
    Fd = Ff @ Matrix.Translation((du, 0, 0.02))           # w: -0.06 (the room side) .. 0 (the camera's side)
    outline = [(-dw / 2 + 0.02, 0.01), (dw / 2 - 0.02, 0.01), *arc(0, spring, dw / 2 - 0.02, 0, math.pi, 12)]
    door.extrude(outline, 0.06, WOOD, 'M_Wood', frame=Fd @ Matrix.Rotation(math.pi, 4, 'Y'), jit=0.02)
    for k in range(1, 5):          # the joints between its planks, both faces
        u = -dw / 2 + k * dw / 5
        hgt = spring + math.sqrt(max(0, (dw / 2) ** 2 - u * u)) - 0.03
        for w in (-0.065, 0.005):
            door.box((u, hgt / 2, w), (0.012, hgt - 0.04, 0.01), WOOD_D, 'M_Wood', jit=0, mtx=Fd)
    # inside: two ledges and a brass latch
    for v in (0.35, 1.25):
        door.box((0.0, v, -0.075), (dw - 0.06, 0.06, 0.02), INK, 'M_Wood', jit=0, mtx=Fd)
    door.box((-dw / 2 + 0.16, 0.95, -0.08), (0.05, 0.12, 0.04), BRASS, jit=0, mtx=Fd)
    door.cyl((0, 0, 0), 0.022, 0.022, 0.06, BRASS, seg=8, mtx=Fd @ Matrix.Translation((-dw / 2 + 0.16, 1.05, -0.12)))
    # outside: long iron strap hinges from the hinge side, studded, a ring pull on a round plate, a keyhole
    for v in (0.32, 1.28):
        door.box((dw * 0.08, v, 0.014), (dw * 0.84, 0.05, 0.008), INK, jit=0, mtx=Fd)
        door.cyl((0, 0, 0), 0.034, 0.034, 0.008, INK, seg=12, jit=0,
                 mtx=Fd @ Matrix.Translation((dw * 0.08 - dw * 0.42, v, 0.01)) @ Matrix.Rotation(R(-90), 4, 'X') @
                 Matrix.Translation((0, 0, -0.004)))
        for k in range(5):
            door.ico(tuple(Fd @ Vector((dw * 0.5 - 0.07 - k * 0.17, v, 0.02))), 0.009, srgb('#6b6570'), sub=1, jit=0)
    pull = Fd @ Vector((-dw / 2 + 0.17, 0.98, 0.01))
    door.cyl((0, 0, 0), 0.045, 0.045, 0.008, INK, seg=14, jit=0,
             mtx=Matrix.Translation(pull) @ Matrix.Rotation(R(90), 4, 'Y'))
    door.ring(0.05, 0.038, 0.012, srgb('#5d5866'), seg=14,
              frame=Matrix.Translation(pull + Vector((0.02, 0, -0.05))) @ Matrix.Rotation(R(90), 4, 'Y'))
    door.box((-dw / 2 + 0.17, 0.86, 0.012), (0.04, 0.06, 0.006), BRASS, jit=0, mtx=Fd)
    door.build('Door', coll, origin=(XI + 0.02, du + dw / 2, 0), extras={'hotspot': 'door', 'hinge': 1})
    b.box((XI - 0.45, du, 0.006), (0.55, 0.85, 0.012), RUST, jit=0.0)
    for k in range(5):
        b.box((XI - 0.45, du - 0.34 + k * 0.17, 0.014), (0.5, 0.05, 0.006), mix(RUST, CREAM, 0.55), jit=0.0)
    for u in (du - dw / 2 - 0.08, du + dw / 2 + 0.08):
        b.box((XI, u, 1.02), (0.19, 0.16, 2.04), BEAM, 'M_Wood', bevel=0.012)
        b.box((XI, u, 0.08), (0.24, 0.21, 0.16), BEAM_D, 'M_Wood', bevel=0.012)
    b.box((XI, du, 2.08), (0.20, dw + 0.34, 0.16), BEAM, 'M_Wood', bevel=0.012)
    b.box((XI, du, 2.19), (0.26, dw + 0.5, 0.06), BEAM_D, 'M_Wood', bevel=0.01)
    # a lantern on a bracket off the portal's right post, toward the room
    c = lantern(b, g, Vector((XI - 0.06, du + dw / 2 + 0.37, 1.93)))
    b.beam(Vector((XI, du + dw / 2 + 0.08, 2.0)), Vector((XI - 0.06, du + dw / 2 + 0.37, 1.98)), 0.02, 0.02, IRON, jit=0)
    b.build('DoorPortal', coll)
    g.build('DoorPortal_Glow', coll, extras={'glow': 1})
    empty('Light_portal', coll, tuple(c), extras={'watts': 10})


# ---------------------------------------------------------------------------------------------------- the studio

def barbell(b, c, plates, length=2.2, r_plate=0.225):
    """A barbell along Y through c, loaded the same both sides: `plates` (colour, thickness, radius) inside out."""
    M = Matrix.Translation(c) @ Matrix.Rotation(R(-90), 4, 'X')        # local +Z: world +Y
    half = length / 2
    b.cyl((0, 0, -0.62), 0.014, 0.014, 1.24, STEEL, seg=12, jit=0, mtx=M)
    for s in (-1, 1):
        z0 = 0.62 if s > 0 else -half
        b.cyl((0, 0, z0), 0.025, 0.025, half - 0.62, STEEL, seg=14, jit=0, mtx=M)
        b.cyl((0, 0, 0.62 if s > 0 else -0.66), 0.038, 0.038, 0.04, STEEL, seg=14, jit=0, mtx=M)
        z = 0.67
        for col, th, rad in plates:
            z0 = z if s > 0 else -z - th
            b.cyl((0, 0, z0), rad, rad, th, col, seg=28, jit=0.01, mtx=M)
            b.cyl((0, 0, z0 - 0.003), 0.05, 0.05, th + 0.006, STEEL, seg=14, jit=0, mtx=M)
            lip = 0.012
            b.ring(rad - 0.004, rad - 0.03, th + 0.004, mix(col, INK, 0.25), seg=28,
                   frame=M @ Matrix.Translation((0, 0, z0 - 0.002)))
            z += th + 0.004 + lip * 0
        cz = z if s > 0 else -z - 0.03
        b.cyl((0, 0, cz), 0.042, 0.042, 0.03, RUST, seg=14, jit=0, mtx=M)


def lifting(coll):
    """The studio's lifting setup: a power rack with a racked bar over a leather bench, a platform with a loaded
    deadlift bar, a dumbbell rack, a plate tree, kettlebells, and the chalkboard training log."""
    b = CB()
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
    b.box((rx0, (ry0 + ry1) / 2, 2.208), (0.058, ry1 - ry0, 0.058), IRON, bevel=0.005, jit=0)
    b.cyl((0, 0, 0), 0.016, 0.016, ry1 - ry0 + 0.22, STEEL, seg=12, jit=0,
          mtx=Matrix.Translation((rx1 + 0.02, ry0 - 0.11, 2.19)) @ Matrix.Rotation(R(-90), 4, 'X'))
    for y in (ry0, ry1):
        for z in [0.3 + 0.075 * k for k in range(24)]:
            b.box((rx1 + 0.0355, y, z), (0.002, 0.02, 0.02), INK, jit=0)
        # J-hooks
        b.box((rx1 + 0.06, y + (0.02 if y < -4 else -0.02), 1.06), (0.06, 0.03, 0.05), RUST, jit=0)
        b.box((rx1 + 0.085, y + (0.02 if y < -4 else -0.02), 1.1), (0.012, 0.03, 0.05), RUST, jit=0)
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
                b.cyl((0, 0, off - 0.003), 0.05, 0.05, 0.056, STEEL, seg=14, jit=0, mtx=Mh)
                off += 0.055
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
        b.box((x, (py0 + py1) / 2, pz / 2), (0.02, py1 - py0, pz + 0.006), STEEL, jit=0)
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
                b.cyl((0, 0, s * 0.07 + (0.002 if s > 0 else -0.012)), rr + 0.003, rr + 0.003, 0.01,
                      (BUMPER['red'], BUMPER['blue'], BUMPER['yellow'], BUMPER['green'])[(j + k) % 4], seg=6, jit=0, mtx=Md)
    # ---- the plate tree, by the mirror
    pt = Vector((1.1, -5.72, 0))
    for a in (0, 90):
        b.box(tuple(pt + Vector((0, 0, 0.025))), (0.58, 0.07, 0.05), IRON, rot=R(a + 45), bevel=0.005, jit=0)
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
            b.cyl((0, 0, off - 0.003), 0.045, 0.045, 0.056, STEEL, seg=12, jit=0, mtx=Mh)
            off += 0.055
    # ---- kettlebells along the end wall
    for k, (x, rr, col) in enumerate(((-1.38, 0.105, srgb('#5d6a7c')), (-1.0, 0.09, RUST), (-0.68, 0.078, TEAL))):
        kb = Vector((x, S0 + 0.17, 0))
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
    b.box((-0.2, 0.19, -0.046), (0.3, 0.022, 0.002), chalk, jit=0, mtx=Fc)
    for k in range(4):
        b.box((-0.25, 0.08 - k * 0.075, -0.046), (0.18 + rng.uniform(-0.04, 0.05), 0.014, 0.002), chalk, jit=0, mtx=Fc)
        b.box((-0.06, 0.08 - k * 0.075, -0.046), (0.07, 0.014, 0.002), chalk, jit=0, mtx=Fc)
    for k, h in enumerate((0.1, 0.16, 0.14, 0.22, 0.27)):
        b.box((0.11 + k * 0.05, -0.17 + h / 2, -0.046), (0.03, h, 0.002), chalk, jit=0, mtx=Fc)
    b.box((0.21, -0.18, -0.046), (0.28, 0.01, 0.002), chalk, jit=0, mtx=Fc)
    b.box((0, -0.335, -0.05), (0.8, 0.03, 0.08), BEAM_D, 'M_Wood', mtx=Fc)
    for k in range(2):
        b.cyl((0, 0, 0), 0.008, 0.008, 0.07, chalk, seg=6, jit=0,
              mtx=Fc @ Matrix.Translation((-0.2 + k * 0.12, -0.315, -0.06)) @ Matrix.Rotation(R(90), 4, 'Y'))
    b.build('LiftingSet', coll, extras={'hotspot': 'lifting'})
    return Vector(((rx0 + px1) / 2 - 0.1, (ry0 + ry1) / 2, 0.9))


def studio_decor(coll, win_coll):
    """The mirror, a banner, lanterns, a towel, a roller and a mat, and a plant on the sill."""
    b, g = CB(), CB()
    rng = random.Random(12)
    # the mirror on the end wall: oak frame, pale glass with two glints
    Fm = frame_y(S0, -1) @ Matrix.Translation((-0.46, 1.2, 0))
    mw, mh = 1.56, 1.72
    for s in (-1, 1):
        b.box((s * (mw / 2 + 0.04), 0, -0.022), (0.08, mh + 0.16, 0.042), WOOD, 'M_Wood', bevel=0.008, mtx=Fm)
        b.box((0, s * (mh / 2 + 0.04), -0.022), (mw, 0.08, 0.042), WOOD, 'M_Wood', bevel=0.008, mtx=Fm)
        for s2 in (-1, 1):
            b.cyl((0, 0, 0), 0.03, 0.03, 0.012, BRASS, seg=10, jit=0,
                  mtx=Fm @ Matrix.Translation((s * (mw / 2 + 0.04), s2 * (mh / 2 + 0.04), -0.055)))
    b.box((0, 0, -0.012), (mw, mh, 0.02), srgb('#d6e2e8'), jit=0, mtx=Fm)
    for du, wid in ((-0.32, 0.09), (-0.12, 0.035), (0.42, 0.06)):
        b.box((du, 0.1, -0.0235), (wid, mh * 1.05, 0.002), srgb('#f1f6f8'), rot=R(-28), jit=0, mtx=Fm)
    # the banner over the rack: a rust pennant with a cream border and a kettlebell
    Fb = BACK @ Matrix.Translation((-4.2, 1.72, 0))
    b.beam(Fb @ Vector((-0.42, 0.74, -0.06)), Fb @ Vector((0.42, 0.74, -0.06)), 0.024, 0.024, BEAM_D, 'M_Wood', jit=0)
    for s in (-1, 1):
        b.ico(tuple(Fb @ Vector((s * 0.44, 0.74, -0.06))), 0.028, BRASS, sub=1)
        b.beam(Fb @ Vector((s * 0.3, 0.74, -0.012)), Fb @ Vector((s * 0.3, 0.74, -0.06)), 0.014, 0.014, IRON, jit=0)
    pen = [(-0.32, 0.12), (0.0, -0.02), (0.32, 0.12), (0.32, 0.72), (-0.32, 0.72)]
    b.extrude(pen, 0.012, RUST, frame=Fb @ Matrix.Translation((0, 0, -0.05)), jit=0.02)
    for (u0, v0, u1, v1) in ((-0.32, 0.12, 0.0, -0.02), (0.0, -0.02, 0.32, 0.12)):
        b.beam(Fb @ Vector((u0, v0 + 0.03, -0.0515)), Fb @ Vector((u1, v1 + 0.03, -0.0515)), 0.025, 0.003, CREAM, jit=0,
               up=Vector((1, 0, 0)))
    for s in (-1, 1):
        b.box((s * 0.29, 0.41, -0.0525), (0.025, 0.52, 0.003), CREAM, jit=0, mtx=Fb)
    b.box((0, 0.69, -0.0525), (0.6, 0.025, 0.003), CREAM, jit=0, mtx=Fb)
    b.cyl((0, 0, 0), 0.095, 0.095, 0.003, CREAM, seg=20, jit=0, mtx=Fb @ Matrix.Translation((0, 0.33, -0.054)))
    b.cyl((0, 0, 0), 0.08, 0.08, 0.004, mix(CREAM, RUST, 0.15), seg=20, jit=0, mtx=Fb @ Matrix.Translation((0, 0.33, -0.056)))
    b.ring(0.075, 0.045, 0.003, CREAM, seg=16, frame=Fb @ Matrix.Translation((0, 0.46, -0.054)))
    # lanterns: one on the back wall by the window, one on the end wall's corner post
    l0 = wall_lantern(b, g, BACK, -5.0, 2.2)
    l1 = wall_lantern(b, g, frame_y(S0, -1), 1.05, 2.15)
    # a towel over the spotter arm, a foam roller and a rolled mat in the corner, a water bottle by the bench
    ty = -3.65 - 0.065          # the +Y spotter arm
    b.box((-0.66, ty, 0.673), (0.2, 0.09, 0.016), CREAM, jit=0.02)
    b.box((-0.66, ty + 0.051, 0.51), (0.2, 0.012, 0.32), CREAM, jit=0.02)
    for k in range(2):
        b.box((-0.66, ty + 0.0575, 0.43 + k * 0.08), (0.2, 0.003, 0.02), TEAL, jit=0)
    b.cyl((0, 0, 0), 0.075, 0.075, 0.46, TEAL, seg=14, jit=0.02,
          mtx=Matrix.Translation((1.52, -6.0, 0.075)) @ Matrix.Rotation(R(90), 4, 'Y') @ Matrix.Translation((0, 0, -0.23)))
    b.cyl((0, 0, 0), 0.06, 0.06, 0.62, SAGE, seg=14, jit=0.02,
          mtx=Matrix.Translation((1.6, -5.8, 0)) @ Matrix.Rotation(R(-14), 4, 'Y'))
    b.cyl((0, 0, 0), 0.062, 0.062, 0.02, mix(SAGE, CREAM, 0.4), seg=14, jit=0,
          mtx=Matrix.Translation((1.6, -5.8, 0)) @ Matrix.Rotation(R(-14), 4, 'Y') @ Matrix.Translation((0, 0, 0.61)))
    wb = Vector((-0.2, -3.38, 0))
    b.lathe(tuple(wb), [(0, 0), (0.036, 0), (0.036, 0.19), (0.016, 0.22), (0.016, 0.235), (0, 0.235)], TEAL, seg=12)
    b.cyl(tuple(wb + Vector((0, 0, 0.225))), 0.018, 0.018, 0.03, INK, seg=10)
    # a plant on the window sill
    sp = Vector((-XI + 0.07, -5.5, 1.175))
    b.cyl(tuple(sp), 0.05, 0.06, 0.1, POT, 'M_Roof', seg=10)
    for k in range(6):
        a = 2 * math.pi * k / 6
        b.ico(tuple(sp + Vector((math.cos(a) * 0.05, math.sin(a) * 0.06, 0.15 + rng.uniform(0, 0.06)))), 0.045,
              mix(LEAF, LEAF_D, rng.random()), sub=1, scale=(1, 1, 1.3))
    b.build('Studio_Decor', coll)
    g.build('Studio_Glow', coll, extras={'glow': 1})
    empty('Light_studio_0', coll, tuple(l0), extras={'watts': 16})
    empty('Light_studio_1', coll, tuple(l1), extras={'watts': 16})
    empty('Light_studio', coll, (0.1, -4.3, 2.3), extras={'watts': 20})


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
GLASS = [srgb(c) for c in ('#e8a75c', '#e9a3b4', '#7cc0b5', '#a68fd0', '#e8cf6a', '#efe6d6', '#6fae86', '#7d9ad8',
                           '#f0b9a0', '#c98bb0')]


def bottle(coll, gf, slot, label, at, shape, color, scale=1.0, cap_col=BRASS):
    """One flacon (its own object, so it can be picked and shown up close) and the glow inside it."""
    b = CB()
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
    b, g, gf = CB(), CB(), CB()
    M = MCAB
    hw, dep_lo, dep_hi = 0.95, 0.46, 0.36
    rng = random.Random(26)
    # plinth, bracket feet and the drawer chest
    b.box((0, 0.045, 0.24), (2 * hw - 0.02, 0.09, 0.44), WOOD_D, 'M_Wood', jit=0, mtx=M)
    for s in (-1, 1):
        b.box((s * (hw - 0.05), 0.045, dep_lo - 0.04), (0.1, 0.09, 0.08), BEAM_D, 'M_Wood', bevel=0.012, mtx=M)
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
            b.box((u, v + 0.045, dep_lo + 0.0215), (0.06, 0.022, 0.002), CREAM, jit=0.03, mtx=M)
            b.ico(tuple(M @ Vector((u, v - 0.02, dep_lo + 0.03))), 0.013, BRASS, sub=1, jit=0)
    b.box((0, 0.88, 0.25), (2 * hw + 0.06, 0.04, dep_lo + 0.06), WOOD_L, 'M_Wood', bevel=0.008, jit=0.01, mtx=M)
    # the display: back, sides, dividers, shelves, top
    v0, v1 = 0.9, 2.16
    vm = (v0 + v1) / 2
    b.box((0, vm, 0.012), (2 * hw, v1 - v0, 0.024), srgb('#5e8582'), jit=0.02, mtx=M)
    for u in (-hw + 0.015, hw - 0.015):
        b.box((u, vm, dep_hi / 2), (0.03, v1 - v0, dep_hi), WOOD, 'M_Wood', jit=0.01, mtx=M)
    for u in (-0.32, 0.32):
        b.box((u, vm, dep_hi / 2), (0.024, v1 - v0, dep_hi - 0.02), WOOD, 'M_Wood', jit=0.01, mtx=M)
    for v in (1.3, 1.7):
        b.box((0, v - 0.0125, dep_hi / 2), (2 * hw - 0.06, 0.025, dep_hi - 0.03), WOOD, 'M_Wood', jit=0.01, mtx=M)
        b.box((0, v - 0.024, dep_hi - 0.012), (2 * hw - 0.06, 0.05, 0.008), BRASS, jit=0, mtx=M)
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
            empty(f'Light_closet_{k}_{j}', coll, tuple(M @ Vector((u, v - 0.1, 0.26))), extras={'watts': 2.4})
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
        d = CB()
        wid = hw - 0.03
        uc = hinge + sgn * wid / 2
        dz = dep_hi + 0.06
        for uu in (hinge + sgn * 0.02, hinge + sgn * (wid - 0.019)):
            d.box((uu, vm, dz), (0.035, v1 - v0 - 0.01, 0.024), WOOD, 'M_Wood', jit=0.01, mtx=M)
        for v in (v0 + 0.03, v1 - 0.035):
            d.box((uc, v, dz - 0.001), (wid - 0.04, 0.05, 0.018), WOOD, 'M_Wood', jit=0.01, mtx=M)
        for v in (1.3 - 0.0125, 1.7 - 0.0125):
            d.box((uc, v, dz - 0.002), (wid - 0.04, 0.02, 0.014), WOOD_D, 'M_Wood', jit=0, mtx=M)
        d.box((uc, vm, dz + 0.001), (0.016, v1 - v0 - 0.06, 0.018), WOOD_D, 'M_Wood', jit=0, mtx=M)
        d.ico(tuple(M @ Vector((hinge + sgn * (wid - 0.05), 1.5, dz + 0.025))), 0.014, BRASS, sub=1, jit=0)
        for v in (v0 + 0.15, v1 - 0.15):
            d.box((hinge + sgn * 0.002, v, dz), (0.012, 0.08, 0.03), BRASS, jit=0, mtx=M)
        hp = M @ Vector((hinge, 0, dz))
        d.build(name, coll, origin=(hp.x, hp.y, 0), extras={'hotspot': 'fragrances', 'hinge': 1})
    return M @ Vector((0, 1.45, 0.2))


def perfume_table(coll):
    """The perfumer's table in the middle of the apothecary: a tiered organ of little vials, a brass scale, a
    mortar, a notebook, blotter strips and a candle; a stool on the room's side."""
    b, g = CB(), CB()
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
            b.box((-0.06 + k * 0.03, s * 0.075, 0.0145), (0.004, 0.11, 0.001), srgb('#b9b0a2'), jit=0,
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
    empty('Light_perfume_candle', coll, tuple(cd + Vector((0, 0, 0.18))), extras={'watts': 4})
    # the rug under it: a rust field in a cream border, a teal ground, a medallion, fringes
    r = CB()
    rx0, rx1, ry0, ry1 = -0.4, 1.5, 3.28, 5.22
    layers = ((RUST, 0.0), (CREAM, 0.07), (TEAL, 0.11), (RUST, 0.2))
    for k, (c, inset) in enumerate(layers):
        r.box(((rx0 + rx1) / 2, (ry0 + ry1) / 2, 0.002 + k * 0.0012),
              (rx1 - rx0 - 2 * inset, ry1 - ry0 - 2 * inset, 0.004), c, jit=0.0)
    for k, (c, s) in enumerate(((CREAM, 0.42), (MUSTARD, 0.3), (ROSE, 0.16))):
        r.box(((rx0 + rx1) / 2, (ry0 + ry1) / 2, 0.0065 + k * 0.0012), (s, s * 1.15, 0.004), c, rot=R(45), jit=0)
    for y in (ry0 - 0.03, ry1 + 0.03):
        for k in range(18):
            r.box((rx0 + 0.05 + k * (rx1 - rx0 - 0.1) / 17, y, 0.002), (0.012, 0.06, 0.003), CREAM, jit=0.02)
    r.build('Rug_Apothecary', coll)
    return Vector((tx, ty, th + 0.1))


def barrels(coll):
    """Two oak barrels in the corner by the door (staves, iron hoops), a little cask on top, bottles on the lid."""
    b = CB()
    st = (srgb('#a8774f'), srgb('#96693f'))
    for (x, y, rm, h) in ((-1.28, 2.72, 0.3, 0.8), (-0.72, 2.62, 0.22, 0.6)):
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
    Mk = Matrix.Translation((-1.28, 2.72, 0.78 + 0.16)) @ Matrix.Rotation(R(90), 4, 'X')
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
        p = Vector((-0.72 + dx, 2.62 + dy, 0.58))
        b.lathe(tuple(p), [(0, 0), (0.035, 0), (0.036, 0.16), (0.014, 0.22), (0.013, 0.28), (0, 0.28)], c, seg=10)
        b.cyl(tuple(p + Vector((0, 0, 0.27))), 0.014, 0.014, 0.02, srgb('#c9a27a'), seg=8, jit=0)
    b.build('Barrels', coll)


def herbs(coll):
    """Bundles of herbs and flowers drying head-down from a pole across the apothecary's end wall."""
    b, g = CB(), CB()
    rng = random.Random(33)
    y, z = A1 - 0.17, 2.42
    b.cyl((0, 0, 0), 0.022, 0.022, 3.2, BEAM_D, 'M_Wood', seg=10, jit=0,
          mtx=Matrix.Translation((-1.6, y, z)) @ Matrix.Rotation(R(90), 4, 'Y'))
    for x in (-1.25, 0.0, 1.25):
        b.beam(Vector((x, A1 - 0.001, z + 0.12)), Vector((x, y, z + 0.02)), 0.02, 0.02, IRON, jit=0)
        b.beam(Vector((x, A1 - 0.001, z - 0.1)), Vector((x, y, z)), 0.016, 0.016, IRON, jit=0)
    flowers = (srgb('#a594cf'), ROSE, SAGE, srgb('#e9c46a'), srgb('#8fb3a4'), srgb('#d98b5f'))
    for k, x in enumerate([-1.45 + 0.27 * i for i in range(12)]):
        if abs(x - 0.38) < 0.15:
            continue
        top = Vector((x, y, z - 0.02))
        b.beam(top, top - Vector((0, 0, 0.07)), 0.006, 0.006, PAL['rope'], jit=0)
        knot = top - Vector((0, 0, 0.08))
        b.cyl(tuple(knot - Vector((0, 0, 0.02))), 0.018, 0.018, 0.03, PAL['rope'], seg=8, jit=0)
        c = flowers[k % len(flowers)]
        L = rng.uniform(0.22, 0.34)
        for j in range(7):
            a = 2 * math.pi * j / 7 + rng.uniform(-0.2, 0.2)
            spread = rng.uniform(0.04, 0.08)
            end = knot + Vector((math.cos(a) * spread, math.sin(a) * spread * 0.6, -L * rng.uniform(0.85, 1.05)))
            b.tube([knot, knot.lerp(end, 0.5) + Vector((0, 0, 0.01)), end], [0.004, 0.0035, 0.003], LEAF_D, seg=4)
            for t in (0.7, 0.85, 1.0):
                b.ico(tuple(knot.lerp(end, t)), rng.uniform(0.016, 0.024), mix(c, CREAM, rng.random() * 0.25), sub=1,
                      scale=(1, 1, 1.3), jit=0.05)
    c = lantern(b, g, Vector((0.38, y, z - 0.03)))
    b.build('Herbs', coll)
    g.build('Herbs_Glow', coll, extras={'glow': 1})
    empty('Light_apothecary_lantern', coll, tuple(c), extras={'watts': 18})


def gramophone(coll):
    """A gramophone on a little teal cabinet against the apothecary's end wall: the record player (task 38)."""
    b = CB()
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
    rec = CB()
    rc = gc + Vector((0, -0.02, 0.121))
    rec.cyl(tuple(rc), 0.14, 0.14, 0.012, INK, seg=32, jit=0)
    rec.cyl(tuple(rc + Vector((0, 0, 0.012))), 0.13, 0.13, 0.004, srgb('#26232c'), seg=32, jit=0)
    rec.cyl(tuple(rc + Vector((0, 0, 0.016))), 0.045, 0.045, 0.002, srgb('#e46f62'), seg=20, jit=0)
    rec.box(tuple(rc + Vector((0.025, 0, 0.0185))), (0.03, 0.008, 0.001), CREAM, jit=0)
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
    # records in a crate beside it
    cr = Vector((1.12, A1 - 0.26, 0))
    b.box(tuple(cr + Vector((0, 0, 0.14))), (0.36, 0.36, 0.28), WOOD_L, 'M_Wood', jit=0.02)
    for k in range(9):
        b.box(tuple(cr + Vector((-0.14 + k * 0.035, 0, 0.27))), (0.012, 0.31, 0.31), RNG.choice(BOOKS), rot=0, jit=0.03)
    b.build('RecordPlayer', coll, extras={'hotspot': 'records'})
    return gc + Vector((0, 0, 0.2))


def apothecary_decor(coll):
    """A window bench under the arched window, a sconce by the door, a potted lemon tree, pots on the sill."""
    b, g = CB(), CB()
    rng = random.Random(4)
    # the window bench
    bx0, bx1, dep = -1.0, -0.1, 0.42
    b.box(((bx0 + bx1) / 2, A1 - dep / 2, 0.21), (bx1 - bx0, dep, 0.42), WOOD_L, 'M_Wood', bevel=0.01, jit=0.02)
    for k in range(2):
        x = bx0 + (k + 0.5) * (bx1 - bx0) / 2
        b.box((x, A1 - dep - 0.006, 0.21), ((bx1 - bx0) / 2 - 0.08, 0.012, 0.28), WOOD, 'M_Wood', jit=0.02)
    b.box(((bx0 + bx1) / 2, A1 - dep / 2, 0.47), (bx1 - bx0 - 0.02, dep - 0.02, 0.1), ROSE, bevel=0.04, jit=0.02)
    for x, c, s in ((-0.85, SAGE, 0.9), (-0.32, MUSTARD, 0.75)):
        b.box((x, A1 - 0.13, 0.66), (0.32 * s, 0.13 * s, 0.28 * s), c, bevel=0.05, rot=R(rng.uniform(-10, 10)), jit=0.02)
    # a sconce on the hearth wall, by the door
    sconce(b, g, frame_y(A0, -1), 1.08, 1.82)
    sc = frame_y(A0, -1) @ Vector((1.08, 1.84, -0.18))
    # a lemon tree in a big pot at the front
    pc = Vector((1.5, 5.38, 0))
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
    # pots of lavender on the back window's sill
    for k, y in enumerate((5.62, 5.86)):
        p = Vector((-XI + 0.07, y, 1.225))
        b.cyl(tuple(p), 0.045, 0.055, 0.09, (POT, CREAM)[k], 'M_Roof', seg=10)
        for j in range(9):
            a = 2 * math.pi * j / 9
            tip = p + Vector((math.cos(a) * 0.04, math.sin(a) * 0.04, 0.2 + rng.uniform(0, 0.06)))
            b.tube([p + Vector((0, 0, 0.08)), tip], [0.004, 0.003], LEAF_D, seg=4)
            b.ico(tuple(tip), 0.016, srgb('#a594cf'), sub=1, scale=(1, 1, 2.0), jit=0.05)
    b.build('Apothecary_Decor', coll)
    g.build('Apothecary_Glow', coll, extras={'glow': 1})
    empty('Light_apothecary_sconce', coll, tuple(sc), extras={'watts': 12})
    empty('Light_apothecary', coll, (0.3, 4.4, 2.3), extras={'watts': 16})


# ---------------------------------------------------------------------------------------------------- the house

ROOMS = {'studio': (S0 + S1) / 2, 'hearth': 0.0, 'apothecary': (A0 + A1) / 2}


def build_room(coll, proxy_coll, win_coll):
    walls(coll, win_coll)
    floors(coll)
    fire_c, fire_n = fireplace(coll)
    shelf_c = bookshelf(coll)
    window_seat(coll)
    chair_m, rug_c = reading_corner(coll, fire_c, fire_n)
    laptop_c = desk(coll)
    cat_c = cat_bed(coll, fire_c + fire_n * 0.95 + Vector((1, 1, 0)).normalized() * -0.25)
    tea_table(coll, (0.15, 0.05, 0))
    hearth_plants(coll)
    string_lights(coll)
    front_door(coll)
    lift_c = lifting(coll)
    studio_decor(coll, win_coll)
    closet_c = fragrance_cabinet(coll)
    perfume_table(coll)
    barrels(coll)
    herbs(coll)
    player_c = gramophone(coll)
    apothecary_decor(coll)

    # the whole house, from in front and a little above; and each room, looking into its corner
    look = Vector((-0.55, -0.15, 1.0))
    empty('Look_room', coll, tuple(look))
    empty('View_room', coll, tuple(look + Vector((1.0, -0.17, 0.62)).normalized() * 17.6))
    # the side rooms from a little toward their end walls; the hearth nearly square on, so its front door stays low
    # in the corner of the picture
    for name, yc, d in (('studio', ROOMS['studio'] + 0.15, (1.0, 0.3, 0.66)), ('hearth', -0.1, (1.0, 0.05, 0.7)),
                        ('apothecary', ROOMS['apothecary'] - 0.15, (1.0, -0.3, 0.66))):
        look = Vector((-0.45, yc, 1.0))
        empty(f'Look_{name}', coll, tuple(look))
        empty(f'View_{name}', coll, tuple(look + Vector(d).normalized() * 8.2))

    def focus(fid, look, back, up=0.25):
        empty(f'Focus_{fid}', coll, tuple(look + back + Vector((0, 0, up))))
        empty(f'FocusLook_{fid}', coll, tuple(look))
    focus('fire', fire_c + Vector((0, 0, 0.55)), Vector((1.6, -2.7, 0.3)))
    focus('books', shelf_c, Vector((2.2, -0.6, 0.15)))
    focus('window', Vector((-XI + 0.3, 0, 1.25)), Vector((2.3, -1.4, 0.1)))
    seat = chair_m @ Vector((0, 0, 0))
    empty('Focus_chair', coll, (seat.x + 1.5, seat.y - 2.0, 1.6))
    empty('FocusLook_chair', coll, tuple((seat + fire_c) / 2 + Vector((0, 0, 0.55))))
    focus('laptop', laptop_c, Vector((-0.25, -1.45, 0.75)))
    focus('records', player_c, Vector((1.0, -1.6, 0.45)))
    focus('cat', cat_c, Vector((0.55, -1.3, 0.3)))
    focus('door', Vector((XI, DOOR_Y, 1.1)), Vector((-2.6, 1.9, 0.5)))
    focus('fragrances', closet_c + Vector((0, 0, 0.15)), Vector((3.35, 0.0, 0.12)), up=0.02)
    focus('lifting', lift_c, Vector((2.7, 1.7, 0.9)), up=0.04)
