"""The music corner on the studio stump (roadmap task 23).

A hand-cranked music box with its lid propped open (comb, pin cylinder, crank, an inlay inside the lid), an
acoustic guitar leaning on the stump and a viola with its bow on a small stand.

- The pin cylinder and the crank are their own objects with a `spin` extra and `spin_by: 'music'`: the app turns
  them about their local X while music plays (src/world/Island.ts).
- The guitar and the viola are their own hotspots (`guitar`, `viola`): hovering says Matthew plays them and a
  click plays a note (src/main.ts, src/audio/Ambient.ts).

Everything is placed in the stump's frame M (from props.charms): x and y across the ground, z up from the
ground at the stump. New parts draw no colour jitter, so nothing else on the island changes colour.
"""
import math
import random

from mathutils import Matrix, Vector

from .util import PAL, Builder, mix, srgb

TOP = 0.77                         # the stump's table top
BOX_AT, BOX_TURN = (0.08, -0.2), 55.0
GUITAR_AT = (100.0, 0.70, 19.0)    # angle round the stump, foot distance, lean (degrees, m, degrees)
VIOLA_AT, VIOLA_TURN = (0.93, -0.02), 72.0

ROSEWOOD = srgb('#b9765a')
BRASS = PAL['brass']
BRASS_DARK = mix(PAL['brass'], PAL['wood_dark'], 0.35)
STEEL = mix(PAL['metal'], PAL['white'], 0.35)
STRING = mix(PAL['metal'], PAL['white'], 0.55)
SPRUCE = srgb('#f2cf96')
MAHOGANY = srgb('#b5774c')
EBONY = PAL['black']
HOLE = srgb('#3d2f2c')
VARNISH = srgb('#c96a3c')
VARNISH_TOP = srgb('#d98250')
BOW = srgb('#6b4632')

R = math.radians


def _ccw(outline):
    area = sum(u0 * v1 - u1 * v0 for (u0, v0), (u1, v1) in zip(outline, outline[1:] + outline[:1]))
    return outline if area > 0 else outline[::-1]


def _basis(o, u, v, w):
    """A frame with columns u, v, w at origin o."""
    m = Matrix.Identity(4)
    for i in range(3):
        m[i][0], m[i][1], m[i][2], m[i][3] = u[i], v[i], w[i], o[i]
    return m


def _outline(halfwidth, vs):
    """Symmetric outline: up the right side (+u) and down the left, from 0 width at vs[0] to 0 width at vs[-1]."""
    right = [(halfwidth(v), v) for v in vs[1:-1]]
    left = [(-u, v) for u, v in reversed(right)]
    return _ccw([(0.0, vs[0])] + right + [(0.0, vs[-1])] + left)


def _ell(v, c, a, r):
    t = (v - c) / a
    return r * math.sqrt(max(0.0, 1 - t * t))


# ---------------------------------------------------------------------------------------------- music box

def music_box(b, g, M, coll, hotspot='studio'):
    """The box in frame Bx (x towards the view, y along the cylinder, z up from the table top)."""
    Bx = M @ Matrix.Translation((BOX_AT[0], BOX_AT[1], TOP)) @ Matrix.Rotation(R(BOX_TURN), 4, 'Z')
    HX, HY, T = 0.12, 0.18, 0.12           # outer half sizes; walls are T of each (14 and 22 mm)
    Z0, Z1 = 0.044, 0.13                   # walls
    shell = lambda z, ro, ri: Bx @ Matrix.Translation((0, 0, z)) @ Matrix.Diagonal((HX * math.sqrt(2) * ro, HY * math.sqrt(2) * ro, 1, 1)) \
        @ Matrix.Rotation(R(45), 4, 'Z')
    # brass bun feet, a dark plinth, the walls, a brass inlay band and a dark rim
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl((sx * (HX - 0.026), sy * (HY - 0.032), -0.003), 0.017, 0.012, 0.028, BRASS, 'M_Wood', seg=8, jit=0, mtx=Bx)
    b.box((0, 0, 0.034), (2 * HX + 0.012, 2 * HY + 0.012, 0.024), PAL['wood_dark'], 'M_Wood', bevel=0.004, jit=0, mtx=Bx)
    b.ring(1.0, 1 - T, Z1 - Z0, ROSEWOOD, 'M_Wood', seg=4, frame=shell(Z0, 1, 1), jit=0)
    b.ring(1.012, 1 - T + 0.02, 0.009, BRASS, 'M_Wood', seg=4, frame=shell(0.079, 1, 1), jit=0)
    b.ring(1.03, 1 - T - 0.02, 0.011, PAL['wood_dark'], 'M_Wood', seg=4, frame=shell(Z1 - 0.006, 1, 1), jit=0)
    # the raised bedplate, the cylinder's two brackets
    ix, iy = HX * (1 - T), HY * (1 - T)
    b.box((0, 0, 0.1), (2 * ix + 0.004, 2 * iy + 0.004, 0.006), BRASS_DARK, 'M_Wood', jit=0, mtx=Bx)
    AX, AZ = -0.03, 0.148                  # the cylinder's axle (along y)
    for sy in (-1, 1):
        b.box((AX, sy * 0.115, 0.125), (0.026, 0.012, 0.05), BRASS_DARK, 'M_Wood', jit=0, mtx=Bx)
    # the crank's bearing: a brass plate standing on the side wall
    wy = HY * (1 - T / 2)
    b.box((AX, wy, 0.146), (0.034, 0.01, 0.04), BRASS, 'M_Wood', bevel=0.003, jit=0, mtx=Bx)
    # the comb: a steel base and fifteen teeth reaching for the pins (glows at night)
    g.box((0.058, 0, 0.1105), (0.03, 0.17, 0.016), BRASS, 'M_Glow', jit=0, mtx=Bx)
    for k in range(15):
        y = (k - 7) * 0.0108
        g.beam((0.05, y, 0.114), (0.011, y, 0.131), 0.0075, 0.0025, BRASS, 'M_Glow', mtx=Bx, jit=0)
    # the lid, hinged along the back top edge and propped open, its inside facing the view
    LIDA = 100.0
    Lf = Bx @ Matrix.Translation((-HX, 0, Z1 + 0.004)) @ Matrix.Rotation(R(-LIDA), 4, 'Y')
    b.box((HX, 0, 0.013), (2 * HX, 2 * HY, 0.024), ROSEWOOD, 'M_Wood', bevel=0.004, jit=0, mtx=Lf)
    b.box((HX, 0, -0.0012), (2 * HX - 0.044, 2 * HY - 0.044, 0.004), PAL['cream'], 'M_Plaster', jit=0, mtx=Lf)
    _notes(b, Lf)
    for sy in (-1, 1):
        b.box((-HX - 0.004, sy * 0.1, Z1 + 0.006), (0.008, 0.03, 0.014), BRASS, 'M_Wood', jit=0, mtx=Bx)
    stay0 = Bx @ Vector((-0.07, iy + 0.004, Z1 - 0.003))     # from the side wall's top edge to the lid
    stay1 = Lf @ Vector((0.11, iy + 0.004, -0.002))
    b.beam(stay0, stay1, 0.005, 0.005, BRASS, 'M_Wood', jit=0)

    # the pin cylinder and the crank turn while music plays
    extras = {'spin': 0.35, 'spin_by': 'music', 'hotspot': hotspot}
    cyl = Builder()
    _cylinder(cyl)
    ob = cyl.build('Charm_Studio_Cylinder', coll, extras=extras, weld=False)
    ob.matrix_world = Bx @ Matrix.Translation((AX, 0.0, AZ)) @ Matrix.Rotation(R(90), 4, 'Z')
    cr = Builder()
    _crank(cr)
    ob = cr.build('Charm_Studio_Crank', coll, extras=extras, weld=False)
    ob.matrix_world = Bx @ Matrix.Translation((AX, HY, AZ)) @ Matrix.Rotation(R(90), 4, 'Z')


def _notes(b, Lf):
    """A pair of beamed brass quavers inlaid inside the lid (lid frame: x up the open lid, -z into the room)."""
    z = -0.0044
    heads = [(0.075, -0.045), (0.06, 0.035)]
    for x, y in heads:
        b.cyl((0, 0, -0.0057), 0.016, 0.016, 0.0026, BRASS, 'M_Wood', seg=10, jit=0,
              mtx=Lf @ Matrix.Translation((x, y, 0)) @ Matrix.Rotation(R(30), 4, 'Z') @ Matrix.Diagonal((0.72, 1.0, 1.0, 1.0)))
        b.box((x + 0.06, y + 0.014, z), (0.12, 0.0055, 0.0024), BRASS, 'M_Wood', jit=0, mtx=Lf)
    (xa, ya), (xb, yb) = heads
    b.beam((xa + 0.118, ya + 0.0115, -0.0046), (xb + 0.118, yb + 0.0165, -0.0046), 0.016, 0.003, BRASS, 'M_Wood',
           mtx=Lf, up=(0, 0, 1), jit=0)


def _cylinder(s):
    """Local frame: x along the axle. A brass drum with flanges and steel pins (they show it turning)."""
    L, RR = 0.2, 0.034
    ry = Matrix.Rotation(R(90), 4, 'Y')
    s.cyl((-L / 2, 0, 0), RR, RR, L, BRASS, 'M_Wood', seg=10, rot=ry, jit=0)
    for x in (-L / 2 - 0.004, L / 2 - 0.002):
        s.cyl((x, 0, 0), 0.038, 0.038, 0.006, BRASS_DARK, 'M_Wood', seg=10, rot=ry, jit=0)
    s.cyl((-0.124, 0, 0), 0.005, 0.005, 0.248, BRASS_DARK, 'M_Wood', seg=6, rot=ry, jit=0)
    rng = random.Random(23)
    for k in range(16):
        x = -0.09 + 0.18 * (k + rng.uniform(0.1, 0.9)) / 16
        a = rng.uniform(0, math.tau)
        s.box((x, 0, RR + 0.0035), (0.007, 0.007, 0.01), STEEL, 'M_Wood', jit=0, mtx=Matrix.Rotation(a, 4, 'X'))


def _crank(s):
    """Local frame: x along the axle, out of the box's side. Axle, hub, arm and a wooden knob."""
    ry = Matrix.Rotation(R(90), 4, 'Y')
    s.cyl((-0.056, 0, 0), 0.006, 0.006, 0.082, BRASS_DARK, 'M_Wood', seg=6, rot=ry, jit=0)   # in through the bearing
    s.cyl((0.02, 0, 0), 0.015, 0.015, 0.008, BRASS, 'M_Wood', seg=8, rot=ry, jit=0)
    s.box((0.031, 0, 0.025), (0.007, 0.014, 0.066), BRASS, 'M_Wood', jit=0)
    s.cyl((0.03, 0, 0.047), 0.0055, 0.0055, 0.02, BRASS, 'M_Wood', seg=6, rot=ry, jit=0)
    s.cyl((0.045, 0, 0.047), 0.011, 0.009, 0.026, PAL['wood_dark'], 'M_Wood', seg=8, rot=ry, jit=0)


# ---------------------------------------------------------------------------------------------- guitar

def _guitar_w(v):
    a, b = _ell(v, 0.17, 0.17, 0.19), _ell(v, 0.385, 0.115, 0.14)
    k = 0.05
    h = max(k - abs(a - b), 0.0) / k
    return max(a, b) + h * h * k / 4


def guitar_frame(M):
    """Frame G: u across, v up the neck, w out of the top; origin at the bottom of the body's back."""
    ang, d, lean = GUITAR_AT
    r = Vector((math.cos(R(ang)), math.sin(R(ang)), 0))
    up = Vector((0, 0, 1))
    v = -r * math.sin(R(lean)) + up * math.cos(R(lean))
    w = r * math.cos(R(lean)) + up * math.sin(R(lean))
    roll = Matrix.Rotation(R(-6), 3, v)          # turned a little, not square to the stump
    w = roll @ w
    u = v.cross(w)
    return M @ _basis(r * d + up * -0.012, u, v, w)


def guitar(coll, M):
    """An acoustic guitar leaning back on the stump's rim."""
    G = guitar_frame(M)
    b = Builder()
    n = 14
    vs = [0.25 * (1 - math.cos(math.pi * k / n)) for k in range(n + 1)]      # 0 .. 0.5, closer at the ends
    out = _outline(_guitar_w, vs)
    b.extrude(out, 0.095, MAHOGANY, 'M_Wood', frame=G, jit=0)
    plate = [(x * 0.955, 0.25 + (y - 0.25) * 0.97) for x, y in out]
    b.extrude(plate, 0.008, SPRUCE, 'M_Wood', frame=G @ Matrix.Translation((0, 0, 0.091)), jit=0)
    b.cyl((0, 0.335, 0.0965), 0.062, 0.062, 0.004, PAL['wood_dark'], 'M_Wood', seg=14, jit=0, mtx=G)    # rosette
    b.cyl((0, 0.335, 0.0985), 0.047, 0.047, 0.0043, HOLE, 'M_Wood', seg=14, jit=0, mtx=G)             # sound hole
    b.box((0, 0.105, 0.1015), (0.15, 0.028, 0.007), HOLE, 'M_Wood', jit=0, mtx=G)                     # bridge
    b.box((0, 0.112, 0.1065), (0.075, 0.004, 0.006), PAL['cream'], 'M_Wood', jit=0, mtx=G)            # saddle
    b.box((0, 0.705, 0.0825), (0.046, 0.45, 0.035), MAHOGANY, 'M_Wood', jit=0, mtx=G)                 # neck
    b.box((0, 0.6625, 0.102), (0.054, 0.515, 0.007), EBONY, 'M_Wood', jit=0, mtx=G)                   # fretboard
    b.box((0, 0.921, 0.103), (0.05, 0.008, 0.013), PAL['cream'], 'M_Wood', jit=0, mtx=G)              # nut
    b.box((0, 0.9925, 0.088), (0.082, 0.155, 0.018), EBONY, 'M_Wood', jit=0, mtx=G)                   # headstock
    for su in (-1, 1):
        for vk in (0.95, 0.995, 1.04):
            b.box((su * 0.053, vk, 0.088), (0.028, 0.012, 0.009), PAL['cream'], 'M_Wood', jit=0, mtx=G)
    for k in range(6):
        p0 = G @ Vector(((k - 2.5) * 0.0115, 0.112, 0.1105))
        p1 = G @ Vector(((k - 2.5) * 0.0085, 0.921, 0.1105))
        b.tube([p0, p1], [0.0011, 0.0011], STRING, 'M_Wood', seg=3, jit=0, cap=False)
    return b.build('Charm_Guitar', coll, extras={'hotspot': 'guitar'}, weld=False)


# ---------------------------------------------------------------------------------------------- viola

def _viola_w(v):
    if v <= 0.175:
        return _ell(v, 0.11, 0.11, 0.12)                   # lower bout
    if v >= 0.265:
        return _ell(v, 0.32, 0.09, 0.095)                  # upper bout, up to 0.41
    if v <= 0.22:                                          # the C-bouts, between sharp corners
        return 0.066 + (0.0967 - 0.066) * ((0.22 - v) / 0.045) ** 2
    return 0.066 + (0.0752 - 0.066) * ((v - 0.22) / 0.045) ** 2


VIOLA_VS = [0.0, 0.008, 0.03, 0.07, 0.11, 0.15, 0.175, 0.198, 0.22, 0.242, 0.265, 0.3, 0.34, 0.375, 0.398, 0.41]


def viola_frames(M, ground):
    """Stand frame S (x towards the viola's front) and viola frame V (u across, v up the neck, w out of the top)."""
    x, y = VIOLA_AT
    S = M @ Matrix.Translation((x, y, ground(x, y) - 0.004)) @ Matrix.Rotation(R(VIOLA_TURN), 4, 'Z')
    lam = R(10)                                             # leans back on the stand
    v = Vector((-math.sin(lam), 0, math.cos(lam)))
    w = Vector((math.cos(lam), 0, math.sin(lam)))
    u = v.cross(w)
    O = Vector((0, 0, 0.13))
    return S, S @ _basis(O, u, v, w), O, u, v, w


def viola(coll, M, ground):
    """A viola resting on a little stand, its bow leaning behind."""
    S, V, O, u, v, w = viola_frames(M, ground)
    b = Builder()
    out = _outline(_viola_w, VIOLA_VS)
    b.extrude(out, 0.044, VARNISH, 'M_Wood', frame=V, jit=0)
    arch = [(p * 0.84, 0.205 + (q - 0.205) * 0.9) for p, q in out]
    b.extrude(arch, 0.007, VARNISH_TOP, 'M_Wood', frame=V @ Matrix.Translation((0, 0, 0.041)), jit=0)
    for su in (-1, 1):                                       # f-holes
        b.beam((su * 0.05, 0.165, 0.0485), (su * 0.04, 0.245, 0.0485), 0.005, 0.003, HOLE, 'M_Wood', mtx=V, jit=0)
        for p, q in ((0.051, 0.161), (0.039, 0.249)):
            b.box((su * p, q, 0.049), (0.009, 0.009, 0.005), HOLE, 'M_Wood', jit=0, mtx=V)
    b.box((0, 0.205, 0.0615), (0.07, 0.004, 0.03), PAL['wood_light'], 'M_Wood', jit=0, mtx=V)          # bridge
    b.box((0, 0.43, 0.056), (0.034, 0.26, 0.01), EBONY, 'M_Wood', jit=0, mtx=V)                        # fingerboard
    b.box((0, 0.485, 0.0337), (0.026, 0.16, 0.0375), VARNISH, 'M_Wood', jit=0, mtx=V)                  # neck
    b.extrude(_ccw([(-0.018, 0.035), (0.018, 0.035), (0.026, 0.14), (-0.026, 0.14)]), 0.008, EBONY, 'M_Wood',
              frame=V @ Matrix.Translation((0, 0, 0.0465)), jit=0)                                     # tailpiece
    b.cyl((0, -0.012, 0.02), 0.006, 0.006, 0.014, EBONY, 'M_Wood', seg=6, rot=Matrix.Rotation(R(-90), 4, 'X'), jit=0, mtx=V)
    b.cyl((0, 0, 0), 0.026, 0.026, 0.009, EBONY, 'M_Wood', seg=10, jit=0,                              # chin rest
          mtx=V @ Matrix.Translation((-0.052, 0.045, 0.0445)) @ Matrix.Diagonal((1.25, 0.8, 1.0, 1.0)))
    b.box((0, 0.595, 0.034), (0.024, 0.07, 0.032), VARNISH, 'M_Wood', jit=0, mtx=V)                    # pegbox
    b.box((0, 0.597, 0.0502), (0.014, 0.055, 0.002), HOLE, 'M_Wood', jit=0, mtx=V)
    for su in (-1, 1):
        for q in (0.575, 0.608):
            b.box((su * 0.018, q, 0.034), (0.014, 0.005, 0.005), EBONY, 'M_Wood', jit=0, mtx=V)
            b.box((su * 0.03, q, 0.034), (0.014, 0.012, 0.016), EBONY, 'M_Wood', jit=0, mtx=V)
    ry = Matrix.Rotation(R(90), 4, 'Y')
    b.cyl((-0.015, 0.65, 0.034), 0.024, 0.024, 0.03, VARNISH, 'M_Wood', seg=10, rot=ry, jit=0, mtx=V)     # scroll
    b.cyl((-0.018, 0.65, 0.034), 0.011, 0.011, 0.036, VARNISH_TOP, 'M_Wood', seg=8, rot=ry, jit=0, mtx=V)
    for k in range(4):
        pts = [V @ Vector(((k - 1.5) * 0.011, 0.138, 0.055)), V @ Vector(((k - 1.5) * 0.012, 0.205, 0.0775)),
               V @ Vector(((k - 1.5) * 0.006, 0.562, 0.0625))]
        b.tube(pts, [0.001] * 3, STRING, 'M_Wood', seg=3, jit=0, cap=False)
    _stand(b, S, O, u, v, w)
    return b.build('Charm_Viola', coll, extras={'hotspot': 'viola'}, weld=False)


def _stand(b, S, O, u, v, w):
    """A black tripod stand: a post behind the viola, a cradle under it, a yoke at the neck; the bow leans on it."""
    P = lambda p: S @ p
    blk = PAL['black']
    post0, post1 = O - v * 0.085 - w * 0.03, O + v * 0.47 - w * 0.03
    b.beam(P(post0), P(post1), 0.016, 0.016, blk, 'M_Wood', jit=0)
    for k in range(3):
        a = R(180 + k * 120)
        foot = Vector((math.cos(a) * 0.2 + post0.x, math.sin(a) * 0.2, 0.006))
        b.beam(P(post0 + Vector((0, 0, 0.004))), P(foot), 0.02, 0.012, blk, 'M_Wood', jit=0)
    low = O - v * 0.016
    b.beam(P(low - w * 0.03), P(low + w * 0.022), 0.014, 0.012, blk, 'M_Wood', jit=0)
    b.beam(P(low + w * 0.022 - u * 0.086), P(low + w * 0.022 + u * 0.086), 0.014, 0.012, blk, 'M_Wood', jit=0)
    for su in (-1, 1):
        b.beam(P(low + w * 0.022 + u * su * 0.075), P(O + v * 0.04 + w * 0.056 + u * su * 0.075), 0.01, 0.01, blk, 'M_Wood', jit=0)
    top = O + v * 0.45
    b.beam(P(post1 - v * 0.02), P(top + w * 0.006), 0.012, 0.012, blk, 'M_Wood', jit=0)
    b.beam(P(top + w * 0.006 - u * 0.026), P(top + w * 0.006 + u * 0.026), 0.01, 0.01, blk, 'M_Wood', jit=0)
    for su in (-1, 1):
        b.beam(P(top + w * 0.006 + u * su * 0.024), P(top + w * 0.055 + u * su * 0.024), 0.008, 0.008, blk, 'M_Wood', jit=0)
    # the bow: tip on the ground beside the stand, stick resting on the top of the post
    tip = Vector((-0.06, 0.25, 0.006))
    rest = post1 + u * 0.016
    d = (rest - tip).normalized()
    frog = tip + d * 0.74
    side = d.cross(Vector((0, 0, 1))).normalized()
    Fb = S @ _basis(tip, d, side, d.cross(side))           # x along the bow, y towards the hair
    b.tube([P(tip), P(frog)], [0.0045, 0.0055], BOW, 'M_Wood', seg=5, jit=0)
    b.tube([Fb @ Vector((0.012, 0.009, 0)), Fb @ Vector((0.69, 0.012, 0))], [0.0028, 0.0028], PAL['cream'], 'M_Wood', seg=4, jit=0)
    b.box((0.69, 0.007, 0), (0.05, 0.022, 0.013), EBONY, 'M_Wood', jit=0, mtx=Fb)          # frog: holds stick and hair
    b.box((0.006, 0.005, 0), (0.024, 0.018, 0.011), PAL['cream'], 'M_Wood', jit=0, mtx=Fb)  # tip
