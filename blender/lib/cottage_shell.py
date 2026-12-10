"""The cottage's shell (task 51): the two back walls with their windows, timber and wainscot, the roof band and the
chimney over them, the L-shaped floor with its foundation, and the timber frames that stand where the rooms meet
(the walls between them are gone: a post, a beam and knee braces mark the apothecary's threshold, an oak strip in the
floor the studio's)."""
import math
import random

from mathutils import Matrix, Vector

from .cottage_base import (
    BEAM, BEAM_D, BOOKS, CB, CREAM, D, E, EAVE, FLOOR, FLOOR_D, FLOOR_S, FLOOR_S2, GROUT, INK, K, L, PANEL, PANEL_D, PARQ,
    PARQ_D, PEAK, PLASTER, PLATE, R, ROOF_CUT, ROOF_TOP, SKY, STONE, STONE_D, STONE_W, T, TILE_A, TILE_B, WALL_L, WALL_R,
    WOOD, WOOD_D, WOOD_L, XS, YA, arc, clip_poly, mix, rect, roof_z, spans_minus, srgb, voussoirs,
)

FIRE_A = 1.32          # the corner fireplace's surround reaches this far along each wall from the back corner
BREAST = 1.2           # the chimney breast above the mantel, set a little back

# the openings through the back walls: u (centre), w (width), v0 (sill), v1 (top of the straight sides), arch
WIN_SEAT = dict(u=3.62, w=0.9, v0=1.12, v1=2.1)          # wall L, over the window seat
WIN_DESK = dict(u=5.5, w=0.8, v0=1.16, v1=2.06)          # wall L, over the study desk
WIN_STUDIO = dict(u=10.1, w=0.7, v0=1.25, v1=2.05)       # wall L, in the studio, by the plate tree
DOOR = dict(u=2.06, w=1.0, v0=0.0, v1=1.5, arch=True)    # wall R, beside the fireplace: the way out
WIN_SINK = dict(u=4.13, w=0.9, v0=1.36, v1=2.16)         # wall R, over the kitchen sink
WIN_APO = dict(u=11.02, w=0.72, v0=1.04, v1=1.86, arch=True)   # wall R, the apothecary's arched window

KITCHEN = (2.78, 6.62)   # the kitchen's run along wall R
CABINET = (7.86, 9.94)   # the fragrance cabinet along wall R
TILE_Y0 = 16 * D / 30    # the kitchen's tiled floor starts on a board line
TILE_X1 = 2.0


def top_w(u):
    """A back wall's top: a little into the roof band, so no sliver of sky shows between them."""
    return roof_z(u) + 0.03


def cut_wall(b, F, u0, u1, top, openings=(), color=PLASTER, mat='M_CottagePlaster', depth=T):
    """A wall in frame F from u0 to u1, v from 0 to top(u), with openings through it (dicts as above)."""
    us = {u0, u1}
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


def wainscot(t, F, u0, u1, gaps, rng, skirt_gaps=None):
    """Beadboard under a chair rail, and a skirting board, on the wall in frame F from u0 to u1, except over `gaps`
    (the skirting skips `skirt_gaps` instead, when given)."""
    for a, c in spans_minus(u0, u1, gaps if skirt_gaps is None else skirt_gaps):
        t.box(((a + c) / 2, 0.065, -0.016), (c - a, 0.13, 0.03), BEAM_D, 'M_Wood', jit=0.02, mtx=F)
    for a, c in spans_minus(u0, u1, gaps):
        t.box(((a + c) / 2, 0.95, -0.021), (c - a, 0.055, 0.04), BEAM, 'M_Wood', bevel=0.006, jit=0.02, mtx=F)
        n = max(1, round((c - a) / 0.105))
        bw = (c - a) / n
        for k in range(n):
            col = mix(PANEL, PANEL_D, rng.random() * 0.7)
            t.box((a + (k + 0.5) * bw, (0.135 + 0.93) / 2, -0.0075), (bw - 0.007, 0.93 - 0.135, 0.013), col, 'M_Wood',
                  jit=0.02, mtx=F)


def casing(t, gl, F, o, sill=True):
    """A window: deep casings, mullions, a sill, and the glass (exported unbaked: the sky shows in it)."""
    u, w = o['u'], o['w']
    v, h = (o['v0'] + o['v1']) / 2, o['v1'] - o['v0']
    for s in (-1, 1):
        t.box((u + s * (w / 2 + 0.029), v, T / 2), (0.07, h + 0.128, T + 0.05), WOOD, 'M_Wood', jit=0.02, mtx=F)
        t.box((u, v + s * (h / 2 + 0.029), T / 2), (w - 0.014, 0.07, T + 0.048), WOOD, 'M_Wood', jit=0.02, mtx=F)
    t.box((u, v, T / 2), (0.035, h, 0.042), WOOD_D, 'M_Wood', mtx=F)
    t.box((u, v, T / 2), (w, 0.035, 0.035), WOOD_D, 'M_Wood', mtx=F)
    if sill:
        t.box((u, v - h / 2 - 0.05, -0.06), (w + 0.24, 0.05, 0.16), WOOD_L, 'M_Wood', jit=0.02, mtx=F)
    gl.extrude(rect(u - w / 2, u + w / 2, v - h / 2, v + h / 2), 0.02, SKY, 'M_Sky',
               frame=F @ Matrix.Translation((0, 0, T / 2 - 0.01)), jit=0)


def casing_arch(t, gl, F, o):
    """An arched window: jambs, a ring of timber voussoirs, glazing bars and a deep sill."""
    r = o['w'] / 2
    for s in (-1, 1):
        t.box((o['u'] + s * (r + 0.029), (o['v0'] + o['v1']) / 2, T / 2), (0.07, o['v1'] - o['v0'], T + 0.05), WOOD,
              'M_Wood', jit=0.02, mtx=F)
    voussoirs(t, F, o['u'], o['v1'], r - 0.006, r + 0.069, -0.025, T + 0.025, 9, WOOD, 'M_Wood', gap=0.003)
    t.box((o['u'], o['v0'] - 0.035, -0.04), (o['w'] + 0.26, 0.05, 0.2), WOOD_L, 'M_Wood', jit=0.02, mtx=F)
    t.box((o['u'], (o['v0'] + o['v1'] + r) / 2, T / 2), (0.03, o['v1'] + r - o['v0'], 0.037), WOOD_D, 'M_Wood', mtx=F)
    for v in (o['v0'] + 0.32, o['v0'] + 0.64, o['v1']):
        t.box((o['u'], v, T / 2), (o['w'] - 0.004, 0.03, 0.03), WOOD_D, 'M_Wood', mtx=F)
    pane = [(o['u'] - r, o['v0']), (o['u'] + r, o['v0'])] + arc(o['u'], o['v1'], r, 0, math.pi, 16)[:-1] + \
        [(o['u'] - r, o['v1'])]
    gl.extrude(pane, 0.02, SKY, 'M_Sky', frame=F @ Matrix.Translation((0, 0, T / 2 - 0.01)), jit=0)


def wall_timber(t, F, posts, studs, plate_gaps, stud_from, braces=()):
    """Half-timbering over the wainscot: posts from the rail to the plate, the plate, studs from the plate up to a
    raking top plate under the roof band, and a few braces. `stud_from`: no studs nearer the corner than this (the
    chimney breast stands there)."""
    for u in posts:
        t.box((u, (0.978 + PLATE - 0.06) / 2, -0.019), (0.12, PLATE - 0.06 - 0.978, 0.036), BEAM, 'M_Wood', bevel=0.006,
              jit=0.03, mtx=F)
    for a, c in spans_minus(-0.0, L, plate_gaps):
        t.box(((a + c) / 2, PLATE, -0.026), (c - a, 0.12, 0.05), BEAM, 'M_Wood', bevel=0.008, mtx=F)
    # the raking top plate, just under the band
    u0 = stud_from - 0.3
    t.beam((u0, top_w(u0) - 0.1, -0.026), (L, top_w(L) - 0.1, -0.026), 0.11, 0.05, BEAM, 'M_Wood', mtx=F,
           up=(0, 0, 1), bevel=0.006)
    for u in studs:
        if u < stud_from:
            continue
        v0, v1 = PLATE + 0.06, top_w(u) - 0.155
        if v1 - v0 > 0.12:
            t.box((u, (v0 + v1) / 2, -0.021), (0.1, v1 - v0, 0.04), BEAM, 'M_Wood', bevel=0.005, jit=0.03, mtx=F)
    for ua, ub in braces:
        va, vb = PLATE + 0.08, top_w(ub) - 0.2
        if vb - va > 0.25:
            t.beam((ua, va, -0.02), (ub, vb, -0.02), 0.085, 0.036, BEAM, 'M_Wood', mtx=F, up=(0, 0, 1))


def walls(coll, win_coll):
    b, t, gl = CB(), CB(), CB()      # plaster; timber and panelling; window glass
    rng = random.Random(51)
    # ---- wall L: the corner block, then the living room (window seat, study), then the studio
    cut_wall(b, WALL_L, -T, L, top_w, [WIN_SEAT, WIN_DESK, WIN_STUDIO])
    # ---- wall R: the door beside the fire, the kitchen window, the apothecary's arched window
    cut_wall(b, WALL_R, 0.0, L, top_w, [DOOR, WIN_SINK, WIN_APO])

    # wainscot: not behind the fireplace, the door, the kitchen's counters or the fragrance cabinet
    wainscot(t, WALL_L, FIRE_A - 0.02, L - 0.12, [], rng)
    door_gap = (DOOR['u'] - DOOR['w'] / 2 - 0.15, DOOR['u'] + DOOR['w'] / 2 + 0.15)
    wainscot(t, WALL_R, FIRE_A - 0.02, L - 0.12, [(door_gap[0], KITCHEN[1] + 0.02), CABINET], rng)

    # half-timbering: posts between the windows, studs above the plate (the kitchen's wall has its shelves instead)
    wall_timber(t, WALL_L, (2.86, 4.62, 6.38, 10.65), (2.86, 4.62, 6.38, 8.1, 9.55, 10.65), [(-0.2, BREAST + 0.02)],
                BREAST + 0.35, braces=((2.86, 2.2), (4.62, 5.3), (6.38, 5.75), (8.1, 7.45), (9.55, 10.2)))
    wall_timber(t, WALL_R, (7.62, 10.18), (2.74, 4.68, 6.62, 7.62, 8.9, 10.18), [(-0.2, BREAST + 0.02)],
                BREAST + 0.35, braces=((2.74, 2.1), (4.68, 5.35), (7.62, 7.05), (10.18, 10.8)))
    for o in (WIN_SEAT, WIN_DESK, WIN_STUDIO):
        casing(t, gl, WALL_L, o)
    casing(t, gl, WALL_R, WIN_SINK, sill=False)
    casing_arch(t, gl, WALL_R, WIN_APO)
    # the walls' cut ends at the wings: a corner post wrapping each end
    for F in (WALL_L, WALL_R):
        h = top_w(L) - 0.02
        t.box((L - 0.055, h / 2, T / 2), (0.12, h, T + 0.07), BEAM, 'M_Wood', bevel=0.01, jit=0.02, mtx=F)

    b.build('Room_Shell', coll, weld=False)
    t.build('Room_Timber', coll, weld=False)
    g = gl.build('Windows', win_coll, extras={'window': 1})
    g.visible_shadow = False


# ---------------------------------------------------------------------------------------------------- the roof

def roof(coll):
    """The roof, cut along the walls: a band of rafters and tiles over each back wall, the tiles in courses stepping
    up toward the back corner, and the chimney's stone stack where the bands meet."""
    b = CB()
    lip, out, over = 0.1, T + 0.55, 0.45     # into the room, out past the wall, past the wings' ends
    raft = 0.15
    for side in ('L', 'R'):
        def P(u, w):     # plan position of (along the wall, out through it)
            return (u, -w) if side == 'L' else (-w, u)
        # the rafters: mitred at the back corner
        pts = [P(lip, -lip), P(L + over, -lip), P(L + over, out), P(-out, out)]
        b.poly([(x, y, roof_z(max(x, y)), roof_z(max(x, y)) + raft) for x, y in pts], BEAM_D, 'M_Wood', jit=0.02)
        # the tiles: a course every 0.21 m, each lifted at its lower edge over the next
        F = WALL_L if side == 'L' else WALL_R
        u = -out
        k = 0
        while u < L + over - 0.01:
            u1 = min(u + 0.21, L + over)
            z0, z1 = roof_z(u) + raft, roof_z(u1) + raft
            prof = [(u, z0), (u1, z1), (u1, z1 + 0.089), (u, z0 + 0.075)]
            c = mix(ROOF_TOP, ROOF_CUT, 0.12 + 0.18 * ((k * 7) % 5) / 4)
            b.extrude(prof, out + lip + 0.03, c, 'M_Roof', frame=F @ Matrix.Translation((0, 0, -lip - 0.03)), jit=0.03)
            u = u1
            k += 1
    # the chimney: a stone stack over the back corner, a cap, two pots
    cx = cy = -0.28
    base = PEAK - 0.5
    topz = PEAK + 1.0
    rng = random.Random(8)
    b.box((cx, cy, (base + topz) / 2), (0.96, 0.96, topz - base), STONE_W, 'M_Stone', jit=0.02)
    z = PEAK + 0.28
    row = 0
    while z < topz - 0.12:
        h = 0.22
        for f in range(4):
            a = R(90 * f)
            n = Vector((math.cos(a), math.sin(a), 0))
            tng = Vector((-n.y, n.x, 0))
            off = -0.4 + (0.14 if (row + f) % 2 else 0.0)
            while off < 0.42:
                w = min(rng.uniform(0.2, 0.32), 0.46 - off)
                p = Vector((cx, cy, z + h / 2)) + n * 0.49 + tng * (off + w / 2)
                b.box(tuple(p), (w - 0.02, 0.03, h - 0.02), mix(STONE, STONE_D, rng.random() * 0.8), 'M_Stone',
                      rot=a + R(90), bevel=0.008, jit=0.03)
                off += w
        z += h
        row += 1
    b.box((cx, cy, topz + 0.04), (1.12, 1.12, 0.08), STONE_D, 'M_Stone', bevel=0.01, jit=0.02)
    for dx in (-0.2, 0.2):
        b.lathe((cx + dx, cy - dx * 0.3, topz + 0.08), [(0, 0), (0.1, 0), (0.08, 0.2), (0.09, 0.26), (0.07, 0.27),
                                                         (0.07, 0.25), (0, 0.25)], srgb('#c9805e'), 'M_Roof', seg=10)
    b.build('Room_Roof', coll, weld=False)
    E('Chimney', coll, (cx + 0.2, cy + 0.06, topz + 0.36))


# ---------------------------------------------------------------------------------------------------- floors

def floors(coll):
    b = CB()
    rng = random.Random(371)
    rim = 0.16
    # the joists under it all (the L inset from the open edges by the rim), the rim beams and the stone footing
    lp = [(-T, -T), (L - rim, -T), (L - rim, D - rim), (D - rim, D - rim), (D - rim, L - rim), (-T, L - rim)]
    b.poly([(x, y, -0.305, -0.035) for x, y in lp], WOOD_D, 'M_Wood', jit=0)
    for (x0, x1, y0, y1) in ((D - rim, L, D - rim, D), (L - rim, L, -T, D - rim),        # studio: front, end
                             (D - rim, D, D, L), (-T, D - rim, L - rim, L)):             # apothecary: front, end
        b.box(((x0 + x1) / 2, (y0 + y1) / 2, -0.168), (x1 - x0, y1 - y0, 0.266), BEAM, 'M_Wood', bevel=0.01, jit=0.02)
    fp = [(-T + 0.06, -T + 0.06), (L - 0.12, -T + 0.06), (L - 0.12, D - 0.12), (D - 0.12, D - 0.12), (D - 0.12, L - 0.12),
          (-T + 0.06, L - 0.12)]
    b.poly([(x, y, -0.69, -0.305) for x, y in fp], STONE_D, 'M_Stone', jit=0)
    # dressed stones along every open edge

    def stones(p0, p1, out):
        p0, p1 = Vector(p0), Vector(p1)
        d = (p1 - p0)
        n = d.length
        d.normalize()
        s = 0.0
        while s < n - 0.08:
            w = min(rng.uniform(0.34, 0.62), n - s)
            h = rng.uniform(0.33, 0.37)
            c = p0 + d * (s + w / 2) + Vector(out) * 0.15
            ang = math.atan2(d.y, d.x)
            b.box((c.x, c.y, -0.302 - h / 2), (w - 0.025, 0.3, h), mix(STONE, STONE_D, 0.35 + rng.random() * 0.65),
                  'M_Stone', rot=ang, bevel=0.025, jit=0.04)
            s += w
    stones((D - 0.02, D - 0.2), (L - 0.02, D - 0.2), (0, 0.17))       # studio front
    stones((L - 0.2, -T + 0.02), (L - 0.2, D - 0.32), (0.17, 0))      # studio end
    stones((D - 0.2, D + 0.02), (D - 0.2, L - 0.02), (0.17, 0))       # apothecary front
    stones((-T + 0.02, L - 0.2), (D - 0.32, L - 0.2), (0, 0.17))      # apothecary end

    # ---- the living room: wide warm boards running toward the studio, butt joints staggered
    bw = D / 30
    for k in range(int(round(YA / bw))):
        y0, y1 = k * bw, min((k + 1) * bw, YA - 0.05)
        if y1 <= TILE_Y0 + 1e-6:
            xa, xb = 0.0, XS - 0.05
        elif y1 <= D + 1e-6:
            xa, xb = TILE_X1 + 0.05, XS - 0.05
        else:
            xa, xb = TILE_X1 + 0.05, D
        xs = sorted({xa, xb, *(rng.uniform(xa + 0.6, xb - 0.6) for _ in range(rng.choice((1, 2, 2, 3))) if xb - xa > 1.4)})
        xs = [x for i, x in enumerate(xs) if i == 0 or x - xs[i - 1] > 0.45 or x == xb]
        for x0, x1 in zip(xs, xs[1:]):
            b.box(((x0 + x1) / 2, (y0 + y1) / 2, -0.012), (x1 - x0 - 0.004, y1 - y0 - 0.005, 0.024),
                  mix(FLOOR, FLOOR_D, rng.random() * 0.85), 'M_Wood', jit=0.03)
    # the kitchen: square tiles, sage and cream, on a bed of grout; a timber edge where they meet the boards
    b.box((TILE_X1 / 2, (TILE_Y0 + YA - 0.05) / 2, -0.023), (TILE_X1, YA - 0.05 - TILE_Y0, 0.022), GROUT, jit=0)
    nx, ny = 8, 18
    tw, th = TILE_X1 / nx, (YA - 0.05 - TILE_Y0) / ny
    for i in range(nx):
        for j in range(ny):
            c = TILE_A if (i + j) % 2 else TILE_B
            b.box(((i + 0.5) * tw, TILE_Y0 + (j + 0.5) * th, -0.008), (tw - 0.008, th - 0.008, 0.016),
                  mix(c, CREAM if c is TILE_B else STONE_W, rng.random() * 0.25), 'M_Stone', jit=0.03)
    b.box((TILE_X1 + 0.025, (TILE_Y0 - 0.025 + YA - 0.05) / 2, -0.009), (0.05, YA - 0.05 - TILE_Y0 + 0.025, 0.03), BEAM,
          'M_Wood', jit=0.02)
    b.box((TILE_X1 / 2, TILE_Y0, -0.009), (TILE_X1, 0.05, 0.03), BEAM, 'M_Wood', jit=0.02)

    # ---- the studio: wider, greyer boards running the length of the wing
    n = 25
    sw = D / n
    for k in range(n):
        yc = (k + 0.5) * sw
        xs = sorted({XS + 0.05, L, *(rng.uniform(XS + 0.6, L - 0.5) for _ in range(rng.choice((1, 2))))})
        xs = [x for i, x in enumerate(xs) if i == 0 or x - xs[i - 1] > 0.5 or x == L]
        for xa, xb in zip(xs, xs[1:]):
            b.box(((xa + xb) / 2, yc, -0.012), (xb - xa - 0.004, sw - 0.005, 0.024), mix(FLOOR_S, FLOOR_S2, rng.random()),
                  'M_Wood', jit=0.03)

    # ---- the apothecary: oak herringbone in a two-board border
    fx0, fx1, fy0, fy1 = 0.2, D - 0.21, YA + 0.05 + 0.2, L - 0.21
    for (x0, x1, y0, y1) in ((0.0, fx0, YA + 0.05, L), (fx1, D, YA + 0.05, L),
                             (fx0, fx1, YA + 0.05, fy0), (fx0, fx1, fy1, L)):
        along_y = (y1 - y0) > (x1 - x0)
        for k in range(2):
            if along_y:
                xa, xb = x0 + (x1 - x0) * k / 2, x0 + (x1 - x0) * (k + 1) / 2
                b.box(((xa + xb) / 2, (y0 + y1) / 2, -0.012), (xb - xa - 0.005, y1 - y0 - 0.004, 0.024),
                      mix(PARQ_D, BEAM, 0.25 + rng.random() * 0.2), 'M_Wood', jit=0.03)
            else:
                ya, yb = y0 + (y1 - y0) * k / 2, y0 + (y1 - y0) * (k + 1) / 2
                b.box(((x0 + x1) / 2, (ya + yb) / 2, -0.012), (x1 - x0 - 0.004, yb - ya - 0.005, 0.024),
                      mix(PARQ_D, BEAM, 0.25 + rng.random() * 0.2), 'M_Wood', jit=0.03)
    Lh, wh = 0.36, 0.09
    cx, cy = (fx0 + fx1) / 2, (fy0 + fy1) / 2
    rot = Matrix.Rotation(R(45), 2)
    for i in range(-60, 61):
        for j in range(-10, 11):
            px, py = i * wh - j * Lh, i * wh + j * Lh
            for (ox, oy, sx, sy, gdir) in ((px, py, Lh, wh, (1, 0)), (px + Lh, py - (Lh - wh), wh, Lh, (0, 1))):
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
    # oak thresholds under the two timber frames
    b.box((XS, D / 2, -0.009), (0.1, D, 0.03), BEAM, 'M_Wood', bevel=0.004, jit=0.02)
    b.box((D / 2, YA, -0.009), (D, 0.1, 0.03), BEAM, 'M_Wood', bevel=0.004, jit=0.02)
    b.build('Room_Floor', coll, weld=False)


# ---------------------------------------------------------------------------------------------------- thresholds

def threshold_frames(coll):
    """Where a wall once stood: a post at the open edge, a post against the back wall, a tie beam between them and
    knee braces, all on stone plinths, leading from the living room to the room beyond. Only the apothecary's stands:
    the studio's came down in task 55 (it hid the study desk), and the oak strip in the floor at XS still marks where
    the studio begins. Add ('Studio', 'living|studio', 'x') back to the list to put it up again."""
    for name, rooms, along in (('Apothecary', 'living|apothecary', 'y'),):
        p = CB()
        # in this frame: s runs across the wing from its back wall (0) to its open edge (D), at the threshold
        def at(s, z):
            return Vector((XS, s, z)) if along == 'x' else Vector((s, YA, z))
        rot = 0.0 if along == 'x' else R(90)
        hb = 2.78
        for s in (0.09, D - 0.09):
            c = at(s, 0)
            p.box((c.x, c.y, 0.11), (0.26, 0.26, 0.22), STONE_W, 'M_Stone', rot=rot, bevel=0.02, jit=0.03)
            p.box((c.x, c.y, (0.22 + hb) / 2), (0.17, 0.17, hb - 0.22), BEAM, 'M_Wood', rot=rot, bevel=0.012, jit=0.02)
        a, c = at(0.0, hb + 0.08), at(D, hb + 0.08)
        p.beam(a, c, 0.2, 0.17, BEAM, 'M_Wood', bevel=0.012)
        for s0, s1 in ((0.17, 0.75), (D - 0.17, D - 0.75)):
            p.beam(at(s0, hb - 0.62), at(s1, hb - 0.01), 0.12, 0.1, BEAM, 'M_Wood', bevel=0.008)
        p.build(f'Passage_{name}', coll, weld=False, extras={'passage': rooms})


def build_shell(coll, win_coll):
    walls(coll, win_coll)
    roof(coll)
    floors(coll)
    threshold_frames(coll)
