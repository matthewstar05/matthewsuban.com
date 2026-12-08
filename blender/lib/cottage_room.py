"""The cottage's interior (task 37): one cosy room inside the island cottage's walls (props.cottage).

Room space: Blender units, Z up, the floor at z = 0. +X is the front (the door and the round window), -X the back
(a window over the window seat), +Y and -Y the gable ends (a window each). The outside is the cottage's: 3.6 m deep
(X) by 4.6 m wide (Y), walls 0.15 m thick, the roof's ridge along Y. The -Y gable is the side we look in from: like
a dollhouse, that wall is only there while baking (so the light inside is a room's light), never exported.

Collections: 'Room' (baked, exported), 'Windows' (the glass: the sky shows through it at runtime, exported unbaked),
'Proxies' (bake-only: the -Y wall). Empties carry what the runtime hangs things on: Fire, View_room / Look_room, and
a Focus_<id> / FocusLook_<id> pair for each thing you can click, and Reserve_closet / Reserve_lifting (floor kept
free for task 26's fragrance cabinet and lifting setup; `size` is the box they fit in, centred on x, y, from the floor).
"""
import math
import random

from mathutils import Matrix, Vector

from .util import PAL, Builder, empty, mix, srgb

R = math.radians
RNG = random.Random(37)

D, W = 3.6, 4.6                # outside, as props.cottage
T = 0.15                       # wall thickness
XI, YI = D / 2 - T, W / 2 - T  # inner faces: x = +-1.65, y = +-2.15
XO, YO = D / 2, W / 2
SLOPE = 1.187                  # the roof's pitch (props.cottage: eave 2.15 at x = -2.35, peak 4.94 at x = 0)
PEAK = 4.74                    # the ceiling boards' underside at the ridge


def ceil_z(x):
    """Underside of the ceiling boards at x."""
    return PEAK - SLOPE * abs(x)


HW = ceil_z(XI)                # where the side walls meet the slope: 2.78
PLATE = 2.58                   # the top plate the rafters sit on

# interior palette: the island's pastels, warmed for lamplight
WOOD = PAL['wood']
WOOD_D = PAL['wood_dark']
WOOD_L = PAL['wood_light']
FLOOR = srgb('#c99b6d')
FLOOR_D = srgb('#b6865a')
PLASTER = srgb('#f6e8cf')
BEAM = srgb('#8a6248')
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
BOOKS = [srgb(c) for c in ('#c8704f', '#6fa9a6', '#d9a441', '#9db896', '#e7a3a4', '#7f8fc4', '#b5654f', '#efd7a8',
                           '#5e8f87', '#a77eaa', '#d98b5f', '#8fae6b', '#f0c9a0', '#4f6a8f')]
LEAF = srgb('#6f9e5c')
LEAF_D = srgb('#527f4b')
POT = PAL['roof_dark']


def frame_x(sign, w0=0.0):
    """A wall frame on the x = sign * XI inner face: u along +Y, v up, w out through the wall."""
    return Matrix(((0, 0, sign, sign * (XI + w0)), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def frame_y(sign, w0=0.0):
    """A wall frame on the y = sign * YI inner face: u along +X, v up, w out through the wall."""
    return Matrix(((1, 0, 0, 0), (0, 0, sign, sign * (YI + w0)), (0, 1, 0, 0), (0, 0, 0, 1)))


def arc(cu, cv, r, a0, a1, seg):
    return [(cu + math.cos(a0 + (a1 - a0) * k / seg) * r, cv + math.sin(a0 + (a1 - a0) * k / seg) * r)
            for k in range(seg + 1)]


def wall_pieces(b, F, pieces, color=PLASTER, mat='M_CottagePlaster'):
    """Each piece an outline in the wall's (u, v), extruded through the wall (w from 0 to T)."""
    for outline in pieces:
        b.extrude(outline, T, color, mat, frame=F, jit=0.0)


def rect(u0, u1, v0, v1):
    return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


# ---------------------------------------------------------------------------------------------------- the shell

def shell(coll, proxy_coll, win_coll):
    b = Builder()
    gl = Builder()          # window glass: shows the sky (exported unbaked)
    # ---- floor: boards running toward the open side, on joists, on the cottage's stone foundation
    n = 18
    for k in range(n):
        x0 = -XO + k * D / n
        cut = RNG.uniform(-1.4, 1.6)
        for y0, y1 in ((-YO, cut - 0.004), (cut + 0.004, YO)):
            c = mix(FLOOR, FLOOR_D, RNG.random() * 0.8)
            b.box((x0 + D / n / 2, (y0 + y1) / 2, -0.012), (D / n - 0.006, y1 - y0, 0.024), c, 'M_Wood', jit=0.02)
    b.box((0, 0, -0.17), (D, W, 0.27), WOOD_D, 'M_Wood', jit=0.0)                 # joists, seen at the cut
    for k in range(9):                                                              # foundation stones at the cut
        x = -XO + (k + 0.5) * D / 9
        h = RNG.uniform(0.32, 0.42)
        b.box((x, -YO + 0.15, -0.3 - h / 2), (D / 9 - 0.03, 0.34, h), mix(STONE, STONE_D, RNG.random() * 0.7),
              'M_Stone', bevel=0.03, jit=0.05)
    b.box((0, 0.15, -0.5), (D - 0.1, W - 0.3, 0.36), STONE_D, 'M_Stone', jit=0.0)

    # ---- front wall (+X): the round window (u -1.05, v 1.5) and the arched door (u 0.45..1.45, top 2.0)
    Ff = frame_x(1)
    rw, ru, rv = 0.55, -1.05, 1.5
    du, dw, spring = 0.95, 1.0, 1.5
    wall_pieces(b, Ff, [
        rect(-YO, ru - rw, 0, HW),
        [(ru - rw, 0), (ru + rw, 0), *arc(ru, rv, rw, 0, -math.pi, 16)],         # under the round window
        [*arc(ru, rv, rw, math.pi, 0, 16), (ru + rw, HW), (ru - rw, HW)],         # over it
        rect(ru + rw, du - dw / 2, 0, HW),
        [*arc(du, spring, dw / 2, math.pi, 0, 12), (du + dw / 2, HW), (du - dw / 2, HW)],   # over the door's arch
        rect(du + dw / 2, YO, 0, HW),
    ])
    # ---- back wall (-X): the window over the seat (u 0, v 1.6, 0.7 x 0.8)
    Fb = frame_x(-1)
    bw, bh, bv = 0.7, 0.8, 1.6
    wall_pieces(b, Fb, [rect(-YO, -bw / 2, 0, HW), rect(bw / 2, YO, 0, HW),
                        rect(-bw / 2, bw / 2, 0, bv - bh / 2), rect(-bw / 2, bw / 2, bv + bh / 2, HW)])
    # ---- +Y gable: the window (u 0, v 1.55, 0.8 x 0.9), the roof line above, and the little round vent
    Fy = frame_y(1)
    sw, sh, sv = 0.8, 0.9, 1.55
    top = lambda u: ceil_z(u) + 0.14                                                # tucked up into the roof
    wall_pieces(b, Fy, [
        [(-XO, 0), (-sw / 2, 0), (-sw / 2, top(-sw / 2)), (-XO, top(-XO))],
        [(sw / 2, 0), (XO, 0), (XO, top(XO)), (sw / 2, top(sw / 2))],
        rect(-sw / 2, sw / 2, 0, sv - sh / 2),
        [(-sw / 2, sv + sh / 2), (sw / 2, sv + sh / 2), (sw / 2, top(sw / 2)), (0, top(0)), (-sw / 2, top(-sw / 2))],
    ])
    # ---- -Y gable: only for the bake (the side we look in from)
    p = Builder()
    Fm = frame_y(-1)
    for outline in ([(-XO, 0), (-sw / 2, 0), (-sw / 2, top(-sw / 2)), (-XO, top(-XO))],
                    [(sw / 2, 0), (XO, 0), (XO, top(XO)), (sw / 2, top(sw / 2))],
                    rect(-sw / 2, sw / 2, 0, sv - sh / 2),
                    [(-sw / 2, sv + sh / 2), (sw / 2, sv + sh / 2), (sw / 2, top(sw / 2)), (0, top(0)), (-sw / 2, top(-sw / 2))]):
        # 2 cm thinner than the real wall, so the cut ends of the walls, floor and roof stand clear of it and
        # bake as the outside sees them (flush with it, they baked black)
        p.extrude(outline, T - 0.02, PLASTER, 'M_CottagePlaster', frame=Fm, jit=0)

    # ---- the roof: pale boards on rafters, the tiles' edge showing at the cut
    for side in (-1, 1):
        for k in range(23):
            y0 = -YO + k * W / 23
            c = mix(WOOD_L, CREAM, RNG.random() * 0.45)
            b.slab((side * (XO + 0.32), ceil_z(XO + 0.32)), (0, PEAK), W / 23 - 0.008, 0.06, c, 'M_Wood',
                   y=y0 + W / 46, jit=0.0)
        b.slab((side * (XO + 0.32), ceil_z(XO + 0.32) + 0.06), (0, PEAK + 0.06), W, 0.16, PAL['roof'], 'M_Roof', jit=0.0)
    # rafters, every 0.62 m, a ridge beam and two heavy tie beams across the room
    ys = [-YI + 0.08 + k * (2 * YI - 0.16) / 7 for k in range(8)]
    for y in ys:
        for side in (-1, 1):
            b.beam((side * XI, y, ceil_z(XI) - 0.07), (0.0, y, PEAK - 0.07), 0.08, 0.13, BEAM, mtx=None,
                   up=(0, 0, 1), bevel=0.01)
    b.beam((0, -YO, PEAK - 0.1), (0, YI, PEAK - 0.1), 0.14, 0.16, BEAM, bevel=0.012)
    for y in (-1.15, 0.95):
        b.beam((-XI, y, PLATE + 0.1), (XI, y, PLATE + 0.1), 0.16, 0.2, BEAM, bevel=0.015)
    # wall framing: top plates, corner posts, posts either side of each opening
    for sx in (-1, 1):
        b.beam((sx * (XI - 0.05), -YO, PLATE), (sx * (XI - 0.05), YI, PLATE), 0.12, 0.14, BEAM, bevel=0.01)
        b.box((sx * (XI - 0.05), YI - 0.05, HW / 2), (0.14, 0.14, HW), BEAM, 'M_Wood', bevel=0.012)
    for u in (ru - rw - 0.08, ru + rw + 0.08, du - dw / 2 - 0.09, du + dw / 2 + 0.09):
        b.box((XI - 0.03, u, PLATE / 2), (0.08, 0.13, PLATE), BEAM, 'M_Wood', bevel=0.01)
    for u in (-bw / 2 - 0.1, bw / 2 + 0.1):
        b.box((-XI + 0.03, u, PLATE / 2), (0.08, 0.13, PLATE), BEAM, 'M_Wood', bevel=0.01)
    b.beam((-XI + 0.03, -YO, 0.07), (-XI + 0.03, YI, 0.07), 0.1, 0.14, BEAM)       # skirting boards
    b.beam((XI - 0.03, -YO, 0.07), (XI - 0.03, du - dw / 2 - 0.02, 0.07), 0.1, 0.14, BEAM)
    b.beam((-XI, YI - 0.03, 0.07), (XI, YI - 0.03, 0.07), 0.1, 0.14, BEAM)

    # ---- windows: deep wooden casings, mullions, sills, and the glass (exported unbaked: the sky shows in it)
    def casing(F, u, v, w, h, sill=True):
        for s in (-1, 1):
            b.box((u + s * (w / 2 + 0.035), v, T / 2), (0.07, h + 0.14, T + 0.05), WOOD, 'M_Wood', jit=0.02, mtx=F)
            b.box((u, v + s * (h / 2 + 0.035), T / 2), (w, 0.07, T + 0.05), WOOD, 'M_Wood', jit=0.02, mtx=F)
        b.box((u, v, T / 2), (0.035, h, 0.035), WOOD_D, 'M_Wood', mtx=F)
        b.box((u, v, T / 2), (w, 0.035, 0.035), WOOD_D, 'M_Wood', mtx=F)
        if sill:
            b.box((u, v - h / 2 - 0.05, -0.06), (w + 0.24, 0.05, 0.16), WOOD_L, 'M_Wood', jit=0.02, mtx=F)
        gl.extrude(rect(u - w / 2, u + w / 2, v - h / 2, v + h / 2), 0.02, srgb('#cfe3f3'), 'M_Sky',
                   frame=F @ Matrix.Translation((0, 0, T / 2 - 0.01)), jit=0)
    casing(Fb, 0, bv, bw, bh)
    casing(Fy, 0, sv, sw, sh)
    # the round window: a timber ring, a cross, and round glass
    Fr = Ff @ Matrix.Translation((ru, rv, 0))
    b.ring(rw + 0.05, rw - 0.07, T + 0.05, WOOD, 'M_Wood', seg=32, frame=Fr @ Matrix.Translation((0, 0, -0.025)))
    b.box((0, 0, T / 2), (0.035, 2 * rw - 0.1, 0.035), WOOD_D, 'M_Wood', mtx=Fr)
    b.box((0, 0, T / 2), (2 * rw - 0.1, 0.035, 0.035), WOOD_D, 'M_Wood', mtx=Fr)
    gl.extrude([(math.cos(a) * (rw - 0.06), math.sin(a) * (rw - 0.06)) for a in (2 * math.pi * k / 32 for k in range(32))],
               0.02, srgb('#cfe3f3'), 'M_Sky', frame=Fr @ Matrix.Translation((0, 0, T / 2 - 0.01)), jit=0)
    # the vent, high in the +Y gable: a little round pane
    Fv = Fy @ Matrix.Translation((0, 4.1, 0))
    b.ring(0.22, 0.15, T + 0.04, WOOD, 'M_Wood', seg=16, frame=Fv @ Matrix.Translation((0, 0, -0.03)))
    gl.extrude([(math.cos(a) * 0.15, math.sin(a) * 0.15) for a in (2 * math.pi * k / 16 for k in range(16))],
               0.02, srgb('#cfe3f3'), 'M_Sky', frame=Fv @ Matrix.Translation((0, 0, -0.012)), jit=0)

    # ---- the door, closed: planks in its arch, iron straps, a latch; and a doormat
    door = Builder()
    Fd = Ff @ Matrix.Translation((du, 0, 0.02))
    outline = [(-dw / 2 + 0.02, 0.01), (dw / 2 - 0.02, 0.01), *arc(0, spring, dw / 2 - 0.02, 0, math.pi, 12)]
    door.extrude(outline, 0.06, WOOD, 'M_Wood', frame=Fd @ Matrix.Rotation(math.pi, 4, 'Y') @ Matrix.Translation((0, 0, 0)), jit=0.02)
    for k in range(1, 5):
        u = -dw / 2 + k * dw / 5
        hgt = spring + math.sqrt(max(0, (dw / 2) ** 2 - u * u)) - 0.03
        door.box((u, hgt / 2, -0.065), (0.012, hgt - 0.04, 0.01), WOOD_D, 'M_Wood', jit=0, mtx=Fd)
    for v in (0.35, 1.25):
        door.box((0.0, v, -0.07), (dw - 0.06, 0.06, 0.02), INK, 'M_Wood', jit=0, mtx=Fd)
    door.box((-dw / 2 + 0.16, 0.95, -0.08), (0.05, 0.12, 0.04), PAL['brass'], 'M_Wood', jit=0, mtx=Fd)
    door.cyl((0, 0, 0), 0.022, 0.022, 0.06, PAL['brass'], seg=8, mtx=Fd @ Matrix.Translation((-dw / 2 + 0.16, 1.05, -0.12)))
    # its origin on the hinge (the far jamb, as outside: props.cottage's Cottage_Door_Pivot), for the swing (task 40)
    door.build('Door', coll, origin=(XI + 0.02, du + dw / 2, 0), extras={'hotspot': 'door', 'hinge': 1})
    b.box((XI - 0.45, du, 0.006), (0.55, 0.85, 0.012), RUST, jit=0.0)
    for k in range(5):
        b.box((XI - 0.45, du - 0.34 + k * 0.17, 0.014), (0.5, 0.05, 0.006), mix(RUST, CREAM, 0.55), jit=0.0)
    # a wall lamp by the door
    lamp = Builder()
    sconce(b, lamp, Ff, du + dw / 2 + 0.36, 1.85)
    ob = b.build('Room_Shell', coll, weld=False)
    lamp.build('Room_Sconce_Glow', coll, extras={'glow': 1})
    p.build('Proxy_Wall', proxy_coll)
    g = gl.build('Windows', win_coll, extras={'window': 1})
    g.visible_shadow = False
    empty('Light_sconce', coll, tuple(Ff @ Vector((du + dw / 2 + 0.36, 1.92, -0.18))), extras={'watts': 14})
    return ob


def sconce(b, g, F, u, v):
    b.box((u, v, -0.012), (0.12, 0.2, 0.024), BEAM, 'M_Wood', mtx=F)
    b.beam((u, v - 0.02, -0.02), (u, v - 0.02, -0.16), 0.02, 0.02, INK, mtx=F)
    g.cyl((0, 0, 0), 0.07, 0.04, 0.12, srgb('#ffd79a'), 'M_Glow', seg=10, jit=0,
          mtx=F @ Matrix.Translation((u, v + 0.02, -0.18)) @ Matrix.Rotation(R(-90), 4, 'X'))


# ---------------------------------------------------------------------------------------------------- fireplace

def fireplace(coll):
    """A corner hearth under the chimney (props.cottage puts it at (-0.75, 1.35)): stone below, plaster above."""
    b, g, e = Builder(), Builder(), Builder()
    corner = Vector((-XI, YI, 0))
    a = 0.95
    A, B = Vector((-XI, YI - a, 0)), Vector((-XI + a, YI, 0))
    C = (A + B) / 2
    nrm = Vector((1, -1, 0)).normalized()
    tng = Vector((1, 1, 0)).normalized()
    half = (B - A).length / 2
    F = Matrix(((tng.x, 0, nrm.x, C.x), (tng.y, 0, nrm.y, C.y), (0, 1, 0, 0), (0, 0, 0, 1)))
    # upper breast: plaster, set a little back, up through the ceiling
    a2 = a - 0.1
    b.extrude([(corner.x, corner.y), (-XI, YI - a2), (-XI + a2, YI)], 4.6, PLASTER, 'M_CottagePlaster',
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
    # a little brass clock, its face to the room
    b.cyl((0, 0, 0), 0.085, 0.085, 0.05, PAL['brass'], seg=14, mtx=F @ Matrix.Translation((0.05, mv + 0.09, 0.07)))
    b.cyl((0, 0, 0), 0.07, 0.07, 0.006, CREAM, seg=14, mtx=F @ Matrix.Translation((0.05, mv + 0.09, 0.118)))
    b.box((0.05, 0.11, 0.126), (0.008, 0.05, 0.004), INK, jit=0, mtx=F @ Matrix.Translation((0, mv + 0.09 - 0.11, 0)))
    # a framed print leaning on the chimney breast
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
    ob = b.build('Fireplace', coll, extras={'hotspot': 'fire'})
    g.build('Fireplace_Glow', coll, extras={'hotspot': 'fire', 'glow': 1})
    e.build('Embers', coll, extras={'hotspot': 'fire', 'ember': 1})
    fire = F @ Vector((0.0, 0.16, -0.24))
    empty('Fire', coll, tuple(fire), extras={'width': 0.5})
    empty('Light_candles', coll, tuple(F @ Vector((-0.48, mv + 0.2, 0.12))), extras={'watts': 3})
    return C, nrm


# ---------------------------------------------------------------------------------------------------- furniture

def armchair(b, M, color):
    """A fat armchair; M's +X is the way it faces."""
    b.box((0.02, 0, 0.23), (0.7, 0.78, 0.26), color, bevel=0.06, mtx=M)                      # base
    b.box((0.06, 0, 0.42), (0.62, 0.56, 0.12), mix(color, CREAM, 0.12), bevel=0.05, mtx=M)  # seat cushion
    b.box((-0.3, 0, 0.62), (0.18, 0.78, 0.68), color, bevel=0.07, mtx=M)                    # back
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
    b = Builder()
    rng = random.Random(371)
    y0, y1, depth, hgt = -2.08, -0.86, 0.34, 2.05
    M = Matrix.Translation((-XI, y0, 0)) @ Matrix.Rotation(R(90), 4, 'Z')      # +X runs along the wall, -Y into the room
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
            # a little stack lying flat and a jar
            for j in range(4):
                b.box((0.84, -depth / 2, v + 0.02 + j * 0.035), (0.24 - j * 0.02, 0.17, 0.033), rng.choice(BOOKS), jit=0.03, mtx=M)
            b.cyl(tuple(M @ Vector((1.06, -depth / 2, v))), 0.05, 0.05, 0.13, srgb('#d4e6e0'), seg=10)
        else:
            books_row(b, M, 0.05, L - 0.05, v, depth - 0.04, rng, max_h=min(0.3, gap))
    books_row(b, M, 0.05, 0.6, shelves[-1], depth - 0.04, rng, max_h=0.27)
    # on top: a plant and a box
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
    b = Builder()
    y0, y1, d = -0.72, 0.72, 0.5
    b.box((-XI + d / 2, 0, 0.21), (d, y1 - y0, 0.42), WOOD_L, 'M_Wood', bevel=0.01, jit=0.02)
    for k in range(3):   # panels on the front
        y = y0 + (k + 0.5) * (y1 - y0) / 3
        b.box((-XI + d + 0.006, y, 0.21), (0.012, (y1 - y0) / 3 - 0.08, 0.28), WOOD, 'M_Wood', jit=0.02)
    b.box((-XI + d / 2, 0, 0.47), (d - 0.02, y1 - y0 - 0.02, 0.1), SAGE, bevel=0.04, jit=0.02)
    for y, c, s in ((-0.45, ROSE, 1.0), (0.42, CREAM, 0.9), (0.18, MUSTARD, 0.7)):
        b.box((-XI + 0.14, y, 0.66), (0.14 * s, 0.34 * s, 0.3 * s), c, bevel=0.06, rot=R(RNG.uniform(-12, 12)), jit=0.02)
    # an open book face down, and a mug on the sill
    b.box((-XI + 0.33, -0.08, 0.535), (0.16, 0.24, 0.025), RUST, rot=R(14), jit=0)
    b.box((-XI + 0.33, -0.08, 0.55), (0.15, 0.22, 0.012), CREAM, rot=R(14), jit=0)
    b.cyl((-XI + 0.07, 0.22, 1.175), 0.04, 0.04, 0.09, srgb('#e88a6a'), seg=10)
    # curtains tied back either side of the window
    for s in (-1, 1):
        u = s * 0.47
        pts = [Vector((-XI + 0.05, u, 2.14)), Vector((-XI + 0.08, u - s * 0.06, 1.62)), Vector((-XI + 0.06, u + s * 0.03, 1.12))]
        b.tube(pts, [0.07, 0.04, 0.07], srgb('#e3bf93'), seg=7)
    b.beam((-XI + 0.06, -0.62, 2.18), (-XI + 0.06, 0.62, 2.18), 0.025, 0.025, PAL['brass'])
    b.build('WindowSeat', coll, extras={'hotspot': 'window'})


def reading_corner(coll, fire_c, fire_n):
    """The armchair right of the hearth, turned half to the fire and half to the room; its lamp on a table at its
    left; the rug between it and the fire."""
    b, g = Builder(), Builder()
    P = Vector((0.0, 1.2, 0))
    yaw = R(-135)
    M = Matrix.Translation(P) @ Matrix.Rotation(yaw, 4, 'Z')
    armchair(b, M, MUSTARD)
    blanket(b, M)
    b.box((0.12, -0.12, 0.6), (0.09, 0.28, 0.24), SAGE, bevel=0.05, rot=0, mtx=M @ Matrix.Rotation(R(-20), 4, 'Y'))
    # side table with a lamp, a mug and a book stack
    st = M @ Vector((-0.05, 0.62, 0))
    b.cyl(tuple(st), 0.04, 0.04, 0.55, WOOD_D, 'M_Wood', seg=8)
    b.cyl(tuple(st), 0.16, 0.18, 0.03, WOOD_D, 'M_Wood', seg=12)
    b.cyl(tuple(st + Vector((0, 0, 0.55))), 0.24, 0.24, 0.035, WOOD, 'M_Wood', seg=16)
    lamp = st + Vector((0.06, 0.06, 0.585))
    b.cyl(tuple(lamp), 0.06, 0.07, 0.03, PAL['brass'], seg=10)
    b.cyl(tuple(lamp + Vector((0, 0, 0.03))), 0.012, 0.012, 0.3, PAL['brass'], seg=6)
    g.cyl(tuple(lamp + Vector((0, 0, 0.27))), 0.15, 0.09, 0.17, srgb('#ffd59a'), 'M_Glow', seg=12, jit=0)
    b.cyl(tuple(st + Vector((-0.1, -0.04, 0.585))), 0.04, 0.04, 0.085, ROSE, seg=10)
    for j in range(3):
        b.box(tuple(st + Vector((0.02, -0.12, 0.6 + j * 0.03))), (0.18 - j * 0.02, 0.12, 0.028), BOOKS[j * 3 + 1],
              rot=R(20 + j * 9), jit=0.02)
    b.build('ReadingChair', coll, extras={'hotspot': 'chair'})
    g.build('ReadingLamp_Glow', coll, extras={'hotspot': 'chair', 'glow': 1})
    empty('Light_reading', coll, tuple(lamp + Vector((0, 0, 0.32))), extras={'watts': 32})
    # the rug: an oval of rings in front of the hearth, the chair at its edge
    r = Builder()
    rc = fire_c + fire_n * 1.4
    ryaw = math.atan2(fire_n.y, fire_n.x)
    cols = (RUST, MUSTARD, CREAM, ROSE, RUST, TEAL)
    for k, c in enumerate(cols):
        s = 1.0 - k * 0.15
        r.cyl((0, 0, 0), s, s, 0.006 + k * 0.0015, c, seg=28, jit=0.0,
              mtx=Matrix.Translation((rc.x, rc.y, 0.0)) @ Matrix.Rotation(ryaw, 4, 'Z') @ Matrix.Diagonal((0.8, 0.62, 1, 1)))
    r.build('Rug', coll)
    return M


def desk(coll):
    b, g, lap = Builder(), Builder(), Builder()
    x0, x1, y_back, dep, top = 0.42, 1.48, YI, 0.58, 0.74
    yc = y_back - dep / 2
    b.box(((x0 + x1) / 2, yc, top - 0.02), (x1 - x0, dep, 0.04), WOOD, 'M_Wood', bevel=0.008, jit=0.02)
    for x in (x0 + 0.04, x1 - 0.04):
        for y in (yc - dep / 2 + 0.04, yc + dep / 2 - 0.04):
            b.box((x, y, (top - 0.04) / 2), (0.05, 0.05, top - 0.04), WOOD_D, 'M_Wood', jit=0.02)
    b.box((x1 - 0.22, yc - 0.02, top - 0.11), (0.36, dep - 0.08, 0.1), WOOD, 'M_Wood', jit=0.02)       # drawer
    b.cyl((0, 0, 0), 0.015, 0.015, 0.03, PAL['brass'], seg=6,
          mtx=Matrix.Translation((x1 - 0.22, yc - dep / 2 + 0.03, top - 0.11)) @ Matrix.Rotation(R(90), 4, 'X'))
    # the laptop: base, keys, and the screen tipped back (it's the chat terminal, task 39)
    lx, ly = 0.86, yc - 0.02
    Ml = Matrix.Translation((lx, ly, top)) @ Matrix.Rotation(R(-8), 4, 'Z')
    lap.box((0, 0, 0.009), (0.34, 0.23, 0.018), srgb('#b9bcc6'), bevel=0.004, jit=0, mtx=Ml)
    lap.box((0, -0.02, 0.019), (0.28, 0.1, 0.003), srgb('#5b5f6b'), jit=0, mtx=Ml)
    Ms = Ml @ Matrix.Translation((0, 0.11, 0.018)) @ Matrix.Rotation(R(-14), 4, 'X')
    lap.box((0, 0.0, 0.115), (0.34, 0.012, 0.23), srgb('#b9bcc6'), bevel=0.004, jit=0, mtx=Ms)
    gscreen = Builder()
    gscreen.box((0, -0.0075, 0.118), (0.3, 0.004, 0.19), srgb('#bfeee0'), 'M_Glow', jit=0, mtx=Ms)
    lap.build('Laptop', coll, extras={'hotspot': 'laptop'})
    gscreen.build('Laptop_Screen', coll, extras={'hotspot': 'laptop', 'glow': 1, 'screen': 1})
    # desk lamp, a mug of pencils, a little cactus, sticky notes on the wall
    dl = Vector((1.3, y_back - 0.12, top))
    b.cyl(tuple(dl), 0.07, 0.08, 0.025, TEAL, seg=10)
    b.beam(dl + Vector((0, 0, 0.02)), dl + Vector((-0.08, -0.04, 0.34)), 0.02, 0.02, TEAL)
    b.beam(dl + Vector((-0.08, -0.04, 0.34)), dl + Vector((-0.22, -0.16, 0.3)), 0.02, 0.02, TEAL)
    g.cyl((0, 0, 0), 0.09, 0.04, 0.11, srgb('#ffe2a8'), 'M_Glow', seg=10, jit=0,
          mtx=Matrix.Translation(dl + Vector((-0.25, -0.18, 0.2))) @ Matrix.Rotation(R(18), 4, 'X'))
    b.cyl((0.55, y_back - 0.12, top), 0.04, 0.04, 0.1, ROSE, seg=10)
    for k in range(4):
        b.beam((0.55 + RNG.uniform(-0.02, 0.02), y_back - 0.12 + RNG.uniform(-0.02, 0.02), top + 0.05),
               (0.55 + RNG.uniform(-0.06, 0.06), y_back - 0.12 + RNG.uniform(-0.05, 0.05), top + 0.2), 0.008, 0.008,
               BOOKS[k * 2])
    b.cyl((1.12, y_back - 0.1, top), 0.035, 0.04, 0.05, POT, 'M_Roof', seg=8)
    b.ico((1.12, y_back - 0.1, top + 0.1), 0.04, LEAF, sub=1, scale=(1, 1, 1.5))
    for k, (x, z, c) in enumerate(((0.62, 1.12, '#f6e27a'), (0.78, 1.18, '#f3b0b8'), (0.7, 1.0, '#b8e0d2'),
                                   (1.18, 1.08, '#f6e27a'))):
        b.box((0, 0, 0), (0.08, 0.006, 0.08), srgb(c), jit=0,
              mtx=Matrix.Translation((x, YI - 0.003, z)) @ Matrix.Rotation(R(RNG.uniform(-8, 8)), 4, 'Y'))
    # a wooden chair tucked in, its back clear of the door's swing (the door hinges at y 1.45 and opens inward)
    Mc = Matrix.Translation((0.98, yc - 0.16, 0)) @ Matrix.Rotation(R(94), 4, 'Z')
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
    empty('Light_desk', coll, tuple(dl + Vector((-0.25, -0.18, 0.12))), extras={'watts': 14})
    return Vector((lx, ly, top + 0.15))


def records(coll):
    """A low sideboard between the round window and the door, a record player on it, a crate of records."""
    b = Builder()
    y0, y1, dep, hgt = -0.29, 0.29, 0.42, 0.62
    xc = XI - dep / 2
    yc = (y0 + y1) / 2
    b.box((xc, yc, hgt / 2 + 0.06), (dep, y1 - y0, hgt - 0.08), TEAL, 'M_Wood', bevel=0.012, jit=0.02)
    b.box((xc - 0.005, yc, hgt + 0.035), (dep + 0.04, y1 - y0 + 0.04, 0.03), WOOD, 'M_Wood', jit=0.02)
    for s in (-1, 1):
        b.box((XI - dep - 0.004, yc + s * (y1 - y0) / 4, hgt / 2 + 0.06), (0.012, (y1 - y0) / 2 - 0.05, hgt - 0.2),
              mix(TEAL, CREAM, 0.15), 'M_Wood', jit=0)
        b.cyl((0, 0, 0), 0.014, 0.014, 0.02, PAL['brass'], seg=6,
              mtx=Matrix.Translation((XI - dep - 0.01, yc + s * 0.05, hgt / 2 + 0.06)) @ Matrix.Rotation(R(-90), 4, 'Y'))
    for sy in (-1, 1):
        for sx in (-1, 1):
            b.cyl((xc + sx * (dep / 2 - 0.04), yc + sy * ((y1 - y0) / 2 - 0.04), 0), 0.018, 0.012, 0.1, WOOD_D, 'M_Wood', seg=6)
    # the record player: a case, the platter, a record with a label, the tonearm
    top = hgt + 0.05
    pc = Vector((xc - 0.02, yc - 0.07, top))
    b.box(tuple(pc + Vector((0, 0, 0.04))), (0.34, 0.36, 0.08), srgb('#a46b4c'), 'M_Wood', bevel=0.01, jit=0)
    # the platter and the record on it: their own object, origin on the spindle, so they can turn (33 rpm)
    rec = Builder()
    rc = pc + Vector((0, -0.04, 0.08))
    rec.cyl(tuple(rc), 0.14, 0.14, 0.012, INK, seg=24, jit=0)
    rec.cyl(tuple(rc + Vector((0, 0, 0.012))), 0.13, 0.13, 0.004, srgb('#26232c'), seg=24, jit=0)
    rec.cyl(tuple(rc + Vector((0, 0, 0.016))), 0.045, 0.045, 0.002, srgb('#e46f62'), seg=16, jit=0)
    rec.box(tuple(rc + Vector((0.025, 0, 0.0185))), (0.03, 0.008, 0.001), CREAM, jit=0)     # a mark on the label, to see it turn
    rec.cyl(tuple(rc + Vector((0, 0, 0.016))), 0.006, 0.006, 0.02, srgb('#c9cdd6'), seg=6, jit=0)
    rec.build('Record', coll, origin=tuple(rc), extras={'hotspot': 'records', 'spin': 3.49})
    b.cyl(tuple(pc + Vector((0.1, 0.12, 0.08))), 0.02, 0.02, 0.04, srgb('#c9cdd6'), seg=8, jit=0)
    b.beam(pc + Vector((0.1, 0.12, 0.115)), pc + Vector((0.04, -0.06, 0.11)), 0.01, 0.01, srgb('#c9cdd6'), jit=0)
    # a speaker beside it
    b.box(tuple(Vector((xc + 0.02, y1 - 0.08, top + 0.12))), (0.2, 0.13, 0.24), WOOD_D, 'M_Wood', bevel=0.01, jit=0)
    b.cyl((0, 0, 0), 0.045, 0.045, 0.01, INK, seg=12,
          mtx=Matrix.Translation((xc - 0.08, y1 - 0.08, top + 0.15)) @ Matrix.Rotation(R(-90), 4, 'Y'))
    # records in a crate on the floor, by the cabinet
    cr = Vector((XI - 0.3, y0 - 0.32, 0))
    b.box(tuple(cr + Vector((0, 0, 0.14))), (0.36, 0.36, 0.28), WOOD_L, 'M_Wood', jit=0.02)
    for k in range(9):
        b.box(tuple(cr + Vector((0, -0.14 + k * 0.035, 0.27))), (0.31, 0.012, 0.31), RNG.choice(BOOKS),
              rot=0, jit=0.03)
    b.build('RecordPlayer', coll, extras={'hotspot': 'records'})
    # and a framed print above it
    f = Builder()
    Fp = frame_x(1) @ Matrix.Translation((yc, 1.55, 0))
    f.box((0, 0, -0.012), (0.5, 0.62, 0.024), WOOD_D, 'M_Wood', jit=0, mtx=Fp)
    f.box((0, 0, -0.026), (0.42, 0.54, 0.006), CREAM, jit=0, mtx=Fp)
    for k, c in enumerate(('#9db896', '#e7a3a4', '#f0c9a0')):
        f.box((-0.08 + k * 0.08, -0.1 + k * 0.1, -0.031), (0.16, 0.16, 0.004), srgb(c), jit=0, mtx=Fp)
    f.build('Print', coll)
    return pc


def cat_bed(coll, c):
    """A round bed on the rug by the fire, and a cat asleep in it (curled up: body, head, ears, the tail round its nose)."""
    b = Builder()
    b.cyl(tuple(c), 0.32, 0.34, 0.12, ROSE, seg=16)
    b.ring(0.34, 0.24, 0.1, mix(ROSE, CREAM, 0.25), 'M_Plain', seg=16, frame=Matrix.Translation(c + Vector((0, 0, 0.1))))
    b.cyl(tuple(c + Vector((0, 0, 0.1))), 0.25, 0.25, 0.04, CREAM, seg=16)
    fur, fur_d = srgb('#f0a868'), srgb('#d9864f')
    body = c + Vector((0.02, -0.02, 0.2))
    b.ico(tuple(body), 0.17, fur, sub=2, scale=(1.15, 0.95, 0.62), jit=0.02)
    for k in range(3):   # stripes
        b.ico(tuple(body + Vector((-0.08 + k * 0.08, 0.0, 0.07))), 0.045, fur_d, sub=1, scale=(0.5, 1.8, 0.5), jit=0)
    head = body + Vector((0.16, -0.08, 0.04))
    b.ico(tuple(head), 0.095, fur, sub=2, scale=(1.0, 1.0, 0.85), jit=0.02)
    for s in (-1, 1):
        ear = head + Vector((0.02 + s * 0.045, s * 0.04, 0.075))
        b.cyl(tuple(ear), 0.03, 0.002, 0.06, fur_d, seg=4)
    b.ico(tuple(head + Vector((0.07, -0.05, -0.02))), 0.03, CREAM, sub=1, scale=(1.2, 1, 0.8), jit=0)
    tail = [body + Vector((-0.17, 0.0, -0.02)), body + Vector((-0.12, -0.16, -0.04)), body + Vector((0.05, -0.2, -0.05)),
            head + Vector((0.06, -0.08, -0.05))]
    b.tube(tail, [0.035, 0.035, 0.03, 0.025], fur_d, seg=6)
    b.build('Cat', coll, extras={'hotspot': 'cat'})
    empty('Purr', coll, tuple(head + Vector((0, 0, 0.12))))
    return head


def fragrances(coll):
    """Task 26: a slim glazed apothecary cabinet in the front corner, stuffed with perfume flacons and hinged doors."""
    b, g, gf = Builder(), Builder(), Builder()
    y0, y1, dep, hgt = -2.12, -1.70, 0.42, 1.88
    W_cab = y1 - y0
    yc = (y0 + y1) / 2
    front_x = XI - dep
    # tapered oak legs
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl((front_x + 0.04 + (dep - 0.08) * (sx > 0), yc + sy * (W_cab / 2 - 0.045), 0),
                  0.015, 0.022, 0.08, WOOD_D, 'M_Wood', seg=6)
    # lower cupboard plinth (z 0.07..0.72) and solid back / sides
    b.box((XI - dep / 2, yc, 0.395), (dep, W_cab, 0.65), WOOD, 'M_Wood', bevel=0.008, jit=0.02)
    b.box((XI - 0.016, yc, 1.29), (0.032, W_cab, 1.14), WOOD_D, 'M_Wood', jit=0.02)
    for y_side in (y0 + 0.016, y1 - 0.016):
        b.box((XI - dep / 2, y_side, 1.29), (dep, 0.032, 1.14), WOOD, 'M_Wood', bevel=0.006, jit=0.02)
    b.box((XI - dep / 2 - 0.01, yc, hgt - 0.015), (dep + 0.05, W_cab + 0.05, 0.04), WOOD, 'M_Wood', bevel=0.01, jit=0.02)
    # interior shelves & warm cream liner behind bottles (recessed shelf front so shelf light washes downward)
    b.box((XI - 0.036, yc, 1.28), (0.008, W_cab - 0.06, 1.06), mix(PLASTER, CREAM, 0.55), 'M_Plain', jit=0.01)
    shelves = (0.72, 1.09, 1.46)
    for sz in shelves:
        b.box((XI - dep / 2 + 0.02, yc, sz - 0.012), (dep - 0.06, W_cab - 0.05, 0.024), WOOD, 'M_Wood', jit=0.01)
    # warm shelf light strips & interior cabinet lights across all three tiers
    for k, lz in enumerate((1.74, 1.38, 1.00)):
        g.box((XI - dep / 2 + 0.02, yc, lz + 0.065), (0.032, W_cab - 0.09, 0.01), srgb('#ffe2a8'), 'M_Glow', jit=0)
        empty(f'Light_closet_{k}', coll, (XI - dep + 0.10, yc, lz), extras={'watts': 2.8})
    # fragrance flacons across the shelves (distinct silhouettes, pastel tints & brass atomizers)
    bottles = [
        # top shelf (z 1.46)
        ('top-square', 'Top shelf · square bottle', 1.42, yc - 0.11, 1.46, 'box', (0.054, 0.044, 0.095), TEAL, PAL['brass'], 0.017),
        ('top-round', 'Top shelf · round bottle', 1.44, yc + 0.01, 1.46, 'cyl', (0.028, 0.028, 0.118), srgb('#e8ae68'), PAL['brass'], 0.015),
        ('top-rose', 'Top shelf · rose bottle', 1.41, yc + 0.11, 1.46, 'box', (0.050, 0.048, 0.080), ROSE, WOOD_D, 0.022),
        # middle shelf (z 1.09)
        ('middle-round', 'Middle shelf · round bottle', 1.42, yc - 0.12, 1.09, 'cyl', (0.032, 0.024, 0.102), srgb('#829ad6'), CREAM, 0.015),
        ('middle-square', 'Middle shelf · square bottle', 1.44, yc - 0.01, 1.09, 'box', (0.058, 0.050, 0.090), srgb('#c8704f'), PAL['brass'], 0.022),
        ('middle-tall', 'Middle shelf · tall bottle', 1.41, yc + 0.10, 1.09, 'cyl', (0.027, 0.027, 0.125), MUSTARD, PAL['brass'], 0.016),
        # lower visible shelf (z 0.72)
        ('bottom-square', 'Bottom shelf · square bottle', 1.43, yc - 0.09, 0.72, 'box', (0.064, 0.046, 0.086), SAGE, WOOD_D, 0.018),
        ('bottom-round', 'Bottom shelf · round bottle', 1.42, yc + 0.06, 0.72, 'cyl', (0.031, 0.026, 0.098), CREAM, ROSE, 0.02),
    ]
    for bottle_id, label, bx, by, bz, kind, dims, col, cap, cap_r in bottles:
        bottle = Builder()
        if kind == 'box':
            bw, bd, bh = dims
            bottle.box((bx, by, bz + bh / 2), (bw, bd, bh), col, 'M_Plain', bevel=0.006, jit=0.01)
        else:
            r0, r1, bh = dims
            bottle.cyl((bx, by, bz), r0, r1, bh, col, 'M_Plain', seg=12, jit=0.01)
        bottle.cyl((bx, by, bz + bh), 0.009, 0.009, 0.016, PAL['brass'], 'M_Plain', seg=8, jit=0)
        bottle.cyl((bx, by, bz + bh + 0.014), cap_r, cap_r * 0.9, 0.028, cap, 'M_Plain', seg=10, jit=0)
        bottle.build(f'ScentBottle_{bottle_id}', coll, extras={
            'hotspot': 'fragrances',
            'bottleSlot': bottle_id,
            'bottleLabel': label,
        })
        gf.ico((bx, by, bz + bh * 0.52), 0.022, mix(col, CREAM, 0.45), 'M_Glow', sub=1, jit=0)
    b.build('FragranceCabinet', coll, extras={'hotspot': 'fragrances'})
    g.build('Fragrance_Glow', coll, extras={'hotspot': 'fragrances', 'glow': 1})
    gf.build('FragranceBottle_Glow', coll, extras={'hotspot': 'fragrances', 'glow': 1})

    # two hinged doors mounted cleanly on front face corners via `mtx=Md` BEFORE `origin=(hx, y_hinge, 0)`
    dw_cab = (W_cab - 0.05) / 2
    hx = front_x - 0.012
    for y_hinge, y_dir, dname in ((y0 + 0.025, 1.0, 'ClosetDoor_L'), (y1 - 0.025, -1.0, 'ClosetDoor_R')):
        d = Builder()
        Md = Matrix.Translation((hx, y_hinge, 0))
        ym = y_dir * (dw_cab / 2)
        # lower paneled section
        d.box((0, ym, 0.405), (0.024, dw_cab - 0.006, 0.62), WOOD, 'M_Wood', bevel=0.004, jit=0.01, mtx=Md)
        d.box((-0.011, ym, 0.405), (0.008, dw_cab - 0.048, 0.48), mix(WOOD_L, CREAM, 0.15), 'M_Wood', jit=0.01, mtx=Md)
        # upper open mullion frame so daylight + shelf glow illuminate the bottles cleanly during baking
        d.box((0, y_dir * 0.014, 1.28), (0.024, 0.028, 1.12), WOOD, 'M_Wood', jit=0.01, mtx=Md)
        d.box((0, y_dir * (dw_cab - 0.014), 1.28), (0.024, 0.028, 1.12), WOOD, 'M_Wood', jit=0.01, mtx=Md)
        d.box((0, ym, 0.728), (0.024, dw_cab, 0.026), WOOD, 'M_Wood', jit=0.01, mtx=Md)
        d.box((0, ym, 1.825), (0.024, dw_cab, 0.028), WOOD, 'M_Wood', jit=0.01, mtx=Md)
        d.box((0, ym, 1.28), (0.016, dw_cab - 0.04, 0.018), WOOD_D, 'M_Wood', jit=0.01, mtx=Md)
        d.box((0, ym, 1.28), (0.016, 0.016, 1.08), WOOD_D, 'M_Wood', jit=0.01, mtx=Md)
        # brass handle near meeting edge
        d.cyl((0, 0, 0), 0.012, 0.014, 0.024, PAL['brass'], 'M_Plain', seg=8, jit=0,
              mtx=Md @ Matrix.Translation((-0.018, y_dir * (dw_cab - 0.032), 0.78)) @ Matrix.Rotation(R(-90), 4, 'Y'))
        d.build(dname, coll, origin=(hx, y_hinge, 0), extras={'hotspot': 'fragrances', 'hinge': 1})
    return Vector((XI - 0.22, yc, 1.15))


def lifting(coll):
    """Task 26: a compact low-profile lifting corner on the open foreground floor (clear of View_room's cat sightline)."""
    b = Builder()
    iron = srgb('#484656')
    chrome = srgb('#cfd4de')
    mat_c = srgb('#4f4a5c')
    pad_c = srgb('#667794')
    # protective rubber mat with chamfered trim
    b.box((0.12, -1.68, 0.008), (1.34, 0.78, 0.016), mat_c, 'M_Plain', bevel=0.008, jit=0.01)
    # bench & low barbell cradle (max z = 0.68 so overview camera clearly sees the sleeping cat & rug behind it)
    Mb = Matrix.Translation((-0.14, -1.56, 0.016)) @ Matrix.Rotation(R(-10), 4, 'Z')
    b.box((0, -0.30, 0.02), (0.60, 0.055, 0.04), iron, 'M_Plain', bevel=0.006, jit=0, mtx=Mb)
    b.box((0, 0.24, 0.02), (0.40, 0.05, 0.04), iron, 'M_Plain', bevel=0.006, jit=0, mtx=Mb)
    b.box((0, -0.02, 0.19), (0.05, 0.56, 0.05), iron, 'M_Plain', jit=0, mtx=Mb)
    b.box((0, 0.22, 0.20), (0.045, 0.045, 0.34), iron, 'M_Plain', jit=0, mtx=Mb)
    b.box((0, -0.26, 0.20), (0.045, 0.045, 0.34), iron, 'M_Plain', jit=0, mtx=Mb)
    # padded bench cushion with terracotta trim stripe
    b.box((0, -0.02, 0.395), (0.27, 0.74, 0.068), pad_c, 'M_Plain', bevel=0.016, jit=0.01, mtx=Mb)
    b.box((0, -0.02, 0.385), (0.28, 0.72, 0.014), RUST, 'M_Plain', jit=0, mtx=Mb)
    # low squat/bench uprights & J-cups (bar at z = 0.54 -> plate tops <= 0.69)
    for sx in (-1, 1):
        b.box((sx * 0.27, -0.30, 0.30), (0.046, 0.046, 0.58), iron, 'M_Plain', bevel=0.006, jit=0, mtx=Mb)
        b.box((sx * 0.27, -0.275, 0.51), (0.052, 0.06, 0.026), RUST, 'M_Plain', jit=0, mtx=Mb)
    bar_y, bar_z = -0.30, 0.54
    b.cyl((0, 0, 0), 0.014, 0.014, 1.12, chrome, 'M_Plain', seg=10, jit=0,
          mtx=Mb @ Matrix.Translation((-0.56, bar_y, bar_z)) @ Matrix.Rotation(R(90), 4, 'Y'))
    for sx in (-1, 1):
        b.cyl((0, 0, 0), 0.022, 0.022, 0.16, chrome, 'M_Plain', seg=10, jit=0,
              mtx=Mb @ Matrix.Translation((sx * (0.56 - 0.16 * (sx > 0)), bar_y, bar_z)) @ Matrix.Rotation(R(90), 4, 'Y'))
        for dx, rad, thk, col in ((0.38, 0.145, 0.032, STONE_D), (0.422, 0.118, 0.026, TEAL),
                                  (0.454, 0.092, 0.022, RUST), (0.478, 0.026, 0.016, PAL['brass'])):
            b.cyl((0, 0, 0), rad, rad, thk, col, 'M_Plain', seg=16, jit=0,
                  mtx=Mb @ Matrix.Translation((sx * dx - thk / 2, bar_y, bar_z)) @ Matrix.Rotation(R(90), 4, 'Y'))
    # kettlebell & pair of hex dumbbells on right half of mat
    kb = Vector((0.55, -1.84, 0.016))
    b.ico(tuple(kb + Vector((0, 0, 0.075))), 0.088, TEAL, 'M_Plain', sub=2, scale=(1.0, 1.0, 0.92), jit=0.01)
    b.cyl(tuple(kb + Vector((0, 0, 0.008))), 0.058, 0.064, 0.016, TEAL, 'M_Plain', seg=12, jit=0)
    b.beam(kb + Vector((-0.055, 0, 0.13)), kb + Vector((-0.045, 0, 0.21)), 0.014, 0.014, iron)
    b.beam(kb + Vector((0.055, 0, 0.13)), kb + Vector((0.045, 0, 0.21)), 0.014, 0.014, iron)
    b.beam(kb + Vector((-0.048, 0, 0.21)), kb + Vector((0.048, 0, 0.21)), 0.015, 0.015, iron)
    for dx, dy, yaw in ((0.44, -1.48, 22), (0.58, -1.58, -18)):
        Md = Matrix.Translation((dx, dy, 0.068)) @ Matrix.Rotation(R(yaw), 4, 'Z')
        b.cyl((0, 0, 0), 0.014, 0.014, 0.24, chrome, 'M_Plain', seg=8, jit=0,
              mtx=Md @ Matrix.Translation((-0.12, 0, 0)) @ Matrix.Rotation(R(90), 4, 'Y'))
        for sx in (-1, 1):
            b.cyl((0, 0, 0), 0.052, 0.052, 0.052, STONE_D, 'M_Plain', seg=6, jit=0,
                  mtx=Md @ Matrix.Translation((sx * 0.095 - 0.026, 0, 0)) @ Matrix.Rotation(R(90), 4, 'Y'))
            b.cyl((0, 0, 0), 0.053, 0.053, 0.01, RUST, 'M_Plain', seg=6, jit=0,
                  mtx=Md @ Matrix.Translation((sx * 0.095 - 0.005, 0, 0)) @ Matrix.Rotation(R(90), 4, 'Y'))
    for k, (dy, rad, col) in enumerate(((-1.38, 0.13, STONE_D), (-1.42, 0.10, MUSTARD))):
        b.cyl((0, 0, 0), rad, rad, 0.024, col, 'M_Plain', seg=14, jit=0,
              mtx=Matrix.Translation((0.68 - k * 0.028, dy, 0.016 + rad)) @ Matrix.Rotation(R(82), 4, 'Y'))
    b.build('LiftingSet', coll, extras={'hotspot': 'lifting'})
    # small low accent light above front entryway corner? nope — daylight & room bounce keep it subtle
    return Vector((0.08, -1.66, 0.42))


def plants(coll):
    b = Builder()
    # moved beneath the +X round window when task 26 placed the fragrance cabinet in the front corner
    pc = Vector((XI - 0.28, -1.10, 0))
    b.cyl(tuple(pc), 0.14, 0.18, 0.28, POT, 'M_Roof', seg=10)
    b.cyl(tuple(pc + Vector((0, 0, 0.28))), 0.19, 0.19, 0.035, mix(POT, CREAM, 0.2), 'M_Roof', seg=10)
    rng = random.Random(9)
    for k in range(11):
        ang = R(115 + 170 * k / 10) + rng.uniform(-0.12, 0.12)      # away from the wall behind it
        h = rng.uniform(0.42, 0.72)
        reach = rng.uniform(0.10, 0.24)
        stem_top = pc + Vector((math.cos(ang) * reach, math.sin(ang) * reach, h))
        b.tube([pc + Vector((0, 0, 0.26)), pc + Vector((math.cos(ang) * reach * 0.4, math.sin(ang) * reach * 0.4, h * 0.6)), stem_top],
               [0.012, 0.010, 0.007], LEAF_D, seg=5)
        # a cluster of broad leaves at each tip (squashed icospheres, like the island's bushes)
        for j in range(3):
            q = stem_top + Vector((math.cos(ang + j * 2.1) * 0.06, math.sin(ang + j * 2.1) * 0.06, rng.uniform(-0.05, 0.03)))
            b.ico(tuple(q), rng.uniform(0.065, 0.095), mix(LEAF, LEAF_D, rng.random()), sub=1,
                  scale=(1.35, 0.95, 0.42), noise_amt=0.12, jit=0.05)
    # a hanging pot from the tie beam over the seat, ivy trailing down
    hp = Vector((-1.15, -0.3, 1.95))
    b.beam(hp + Vector((0, 0, 0.16)), Vector((-1.15, -0.3, ceil_z(1.15) - 0.12)), 0.008, 0.008, PAL['rope'])
    b.cyl(tuple(hp), 0.09, 0.12, 0.16, CREAM, 'M_Roof', seg=10)
    for k in range(7):
        ang = 2 * math.pi * k / 7
        p0 = hp + Vector((math.cos(ang) * 0.1, math.sin(ang) * 0.1, 0.14))
        pts = [p0, p0 + Vector((math.cos(ang) * 0.08, math.sin(ang) * 0.08, -0.12)),
               p0 + Vector((math.cos(ang) * 0.1, math.sin(ang) * 0.1, -0.35 - rng.uniform(0, 0.35)))]
        b.tube(pts, [0.006, 0.005, 0.004], LEAF_D, seg=4)
        for t in (0.25, 0.5, 0.75, 1.0):
            q = pts[1].lerp(pts[2], t) if t > 0.3 else pts[0].lerp(pts[1], t * 3)
            b.ico(tuple(q), 0.032, mix(LEAF, LEAF_D, rng.random()), sub=1, scale=(1, 1, 0.5), jit=0.04)
    # little pots on the +Y window sill
    for k, x in enumerate((-0.25, 0.0, 0.24)):
        p = Vector((x, YI - 0.06, 1.1 - 0.03))
        b.cyl(tuple(p), 0.04, 0.05, 0.08, (POT, CREAM, TEAL)[k], 'M_Roof', seg=8)
        b.ico(tuple(p + Vector((0, 0, 0.12))), 0.06, mix(LEAF, LEAF_D, k / 3), sub=1, scale=(1, 1, 1.2 - k * 0.2))
    b.build('Plants', coll)


def string_lights(coll):
    """Fairy lights along the tie beam and both top plates: a cord that sags between hooks, warm bulbs on it."""
    cord, g = Builder(), Builder()
    runs = [
        [Vector((-XI + 0.06, -YO + 0.1, PLATE - 0.08)), Vector((-XI + 0.06, YI - 0.1, PLATE - 0.08))],
        [Vector((XI - 0.06, -YO + 0.1, PLATE - 0.08)), Vector((XI - 0.06, YI - 0.1, PLATE - 0.08))],
        [Vector((-XI + 0.1, 0.95, PLATE - 0.02)), Vector((XI - 0.1, 0.95, PLATE - 0.02))],
    ]
    bulbs = []
    for a, c in runs:
        n_hooks = max(2, int((c - a).length / 0.9))
        pts = []
        for k in range(n_hooks * 8 + 1):
            t = k / (n_hooks * 8)
            p = a.lerp(c, t)
            sag = 0.12 * math.sin(math.pi * ((t * n_hooks) % 1.0))
            pts.append(p - Vector((0, 0, sag)))
        cord.tube(pts, [0.005] * len(pts), INK, seg=4, cap=False)
        for k in range(2, len(pts) - 1, 3):
            q = pts[k] - Vector((0, 0, 0.025))
            cols = ('#ffd88a', '#ffc27a', '#ffe7b0', '#ffb3a0')
            g.ico(tuple(q), 0.02, srgb(cols[(k // 3) % 4]), 'M_Glow', sub=1, scale=(1, 1, 1.25), jit=0)
            bulbs.append(q)
    cord.build('StringLights', coll)
    g.build('StringLights_Glow', coll, extras={'glow': 1, 'twinkle': 1})
    for k, q in enumerate(bulbs[::5]):
        empty(f'Light_bulb_{k}', coll, tuple(q), extras={'watts': 2.5})


def build_room(coll, proxy_coll, win_coll):
    shell(coll, proxy_coll, win_coll)
    fire_c, fire_n = fireplace(coll)
    shelf_c = bookshelf(coll)
    window_seat(coll)
    chair_m = reading_corner(coll, fire_c, fire_n)
    laptop_c = desk(coll)
    player_c = records(coll)
    cat_c = cat_bed(coll, fire_c + fire_n * 0.95 + Vector((1, 1, 0)).normalized() * -0.25)
    closet_c = fragrances(coll)
    lift_c = lifting(coll)
    plants(coll)
    string_lights(coll)
    # the view: from outside the open -Y gable, a little above eye height, looking into the room
    empty('View_room', coll, (0.9, -8.8, 2.4))
    empty('Look_room', coll, (-0.1, 0.4, 1.45))
    # where the camera goes to look at each thing (click-to-focus)
    def focus(fid, look, back, up=0.25):
        empty(f'Focus_{fid}', coll, tuple(look + back + Vector((0, 0, up))))
        empty(f'FocusLook_{fid}', coll, tuple(look))
    focus('fire', fire_c + Vector((0, 0, 0.55)), Vector((1.2, -3.0, 0.2)))
    focus('books', shelf_c, Vector((2.0, -1.2, 0.1)))
    focus('window', Vector((-XI + 0.3, 0, 1.25)), Vector((2.0, -2.2, 0.1)))
    # the chair from the room: its lamp, blanket and side table, the cat at its feet and the fire beside it (from
    # the seat itself the hearth filled the whole frame)
    seat = chair_m @ Vector((0, 0, 0))
    empty('Focus_chair', coll, (seat.x + 0.6, seat.y - 2.2, 1.55))
    empty('FocusLook_chair', coll, tuple((seat + fire_c) / 2 + Vector((0, 0, 0.55))))
    focus('laptop', laptop_c, Vector((-0.25, -1.45, 0.75)))     # high enough to look over the desk chair's back
    focus('records', player_c + Vector((0, 0, 0.1)), Vector((-1.5, -1.5, 0.2)))
    focus('cat', cat_c, Vector((0.3, -1.4, 0.25)))
    focus('door', Vector((XI, 0.95, 1.1)), Vector((-1.9, -1.6, 0.15)))
    focus('fragrances', closet_c, Vector((-2.10, -0.32, 0.18)), up=0.02)
    focus('lifting', lift_c + Vector((0.04, 0, 0.02)), Vector((-0.75, -1.70, 0.65)), up=0.04)
