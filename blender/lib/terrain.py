"""Island + islet terrain: grassy top (vertex colour RGB = albedo, A = grass density),
faceted rocky underside with strata, and water ribbons (pond, stream, waterfall)."""
import math
import random

import bmesh
import bpy
from mathutils import Vector, noise

from . import layout as L
from .util import PAL, Builder, mix, srgb

TAU = math.tau


# ---------------------------------------------------------------- noise helpers

def n2(x, y, s=1.0, off=0.0):
    return noise.noise(Vector((x * s + off, y * s - off * 0.37, 0.5 + off * 0.11)), noise_basis='PERLIN_NEW')


def n3(p, s=1.0, off=0.0, basis='PERLIN_NEW'):
    return noise.noise(Vector((p[0] * s + off, p[1] * s - off * 0.31, p[2] * s + off * 0.7)), noise_basis=basis)


def fbm(x, y, s, octaves=4, off=0.0):
    amp, tot, norm = 1.0, 0.0, 0.0
    for i in range(octaves):
        tot += amp * n2(x, y, s * (2 ** i), off + i * 7.13)
        norm += amp
        amp *= 0.5
    return tot / norm


def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def gauss(x, y, cx, cy, s):
    return math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s))


def seg_dist(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy + 1e-9)))
    qx, qy = ax + t * dx, ay + t * dy
    return math.hypot(px - qx, py - qy)


def poly_dist(px, py, pts):
    return min(seg_dist(px, py, *pts[i], *pts[i + 1]) for i in range(len(pts) - 1))


# ---------------------------------------------------------------- main island fields

STREAM = [(-1.9, -10.7), (-2.3, -12.3), (-2.5, -13.7), (-2.75, -15.4), (-2.85, -16.4)]


def edge_r(theta, R=L.ISLAND_R, off=0.0):
    c, s = math.cos(theta), math.sin(theta)
    return R * (1 + 0.1 * n2(c * 1.1, s * 1.1, 1, off) + 0.035 * n2(c * 2.9, s * 2.9, 1, off + 3.3))


def height_base(x, y):
    h = 0.85 * fbm(x, y, 0.06, 3) + 0.22 * fbm(x, y, 0.2, 2, 5.0)
    h += 4.0 * gauss(x, y, 0.5, 13.2, 5.0)        # back hill behind the windmill
    h += 3.0 * gauss(x, y, -10.0, 8.0, 4.2)       # back-left hill
    h += 1.6 * gauss(x, y, 12.0, 9.5, 3.4)        # back-right rise
    h += 1.8 * gauss(x, y, *L.TREE, 3.6)          # the tree's knoll
    h -= 0.4 * gauss(x, y, 9.0, -9.0, 5.0)        # low meadow by the pier
    return h


SITES = [  # (x, y, radius) areas flattened for buildings
    (L.COTTAGE[0], L.COTTAGE[1], L.COTTAGE[2]),
    (L.WORKSHOP[0], L.WORKSHOP[1], L.WORKSHOP[2]),
    (L.WINDMILL[0], L.WINDMILL[1], L.WINDMILL[2]),
    (L.PLAZA[0], L.PLAZA[1], L.PLAZA[2]),
    (L.MAILBOX[0], L.MAILBOX[1], 0.8),
    (L.STUDIO_NOOK[0], L.STUDIO_NOOK[1], 1.0),
    (L.ARCADE[0], L.ARCADE[1], 0.9),
]
# small level, worn patches under props (not buildings): unlike SITES, the rock scatter doesn't steer round them
PADS = [
    (L.CHESS[0], L.CHESS[1], 1.15),
]
_SITE_H = {}


def pond_level():
    return height_base(L.POND[0], L.POND[1]) - 0.12


def path_mask(x, y):
    d = min(poly_dist(x, y, p) for p in L.PATHS)
    m = 1.0 - smooth(L.PATH_W * 0.42, L.PATH_W * 0.42 + 0.35, d)
    # the landing at the pier head, a little wider than the deck
    px, py, deg = L.PIER
    a0, a1, hw = L.PIER_LANDING
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    dl = seg_dist(x, y, px + c * a0, py + s * a0, px + c * a1, py + s * a1)
    return max(m, 1.0 - smooth(hw, hw + 0.35, dl))


def stream_mask(x, y):
    d = poly_dist(x, y, STREAM)
    # Keep the ribbon clear even where coarse terrain triangles cut across its bank.
    return 1.0 - smooth(0.55, 0.79, d)


def height(x, y, with_rim=True):
    h = height_base(x, y)
    for sx, sy, r in SITES + PADS:
        th = _SITE_H.setdefault((sx, sy), height_base(sx, sy))
        d = math.hypot(x - sx, y - sy)
        w = 1.0 - smooth(r * 0.85, r + 1.8, d)
        h = h + (th - h) * w
    # Extend the cottage threshold pad slightly over the front stoop so the opening door & doorstep pot never hit the hillside
    cot_th = _SITE_H[(L.COTTAGE[0], L.COTTAGE[1])]
    d_stoop = math.hypot(x - (-6.55), y - (-1.35))
    h = h + (cot_th - h) * (1.0 - smooth(0.85, 2.05, d_stoop))
    # pond basin
    px, py, pr = L.POND
    d = math.hypot(x - px, y - py)
    lvl = pond_level()
    bank = 1.0 - smooth(pr + 0.2, pr + 1.8, d)
    h = h + (lvl + 0.14 - h) * bank
    if d < pr + 0.25:
        # steep little bank, then a bowl
        rim = smooth(pr - 0.45, pr + 0.25, d)
        bowl = lvl - 0.65 * (1 - min(1.0, d / pr) ** 2) - 0.08
        h = min(h, bowl * (1 - rim) + (lvl + 0.14) * rim)
    # stream channel
    sm = stream_mask(x, y)
    if sm > 0:
        h = h - 0.28 * sm
    h -= 0.06 * path_mask(x, y)
    if with_rim:
        r = math.hypot(x, y)
        t = r / edge_r(math.atan2(y, x))
        h -= 0.45 * smooth(0.9, 1.0, t)
    return h


MEADOW = srgb('#a0bc76')
MEADOW_SUN = srgb('#bdcc86')
MEADOW_SHADE = srgb('#7fa273')


def ground_color(x, y):
    """-> (albedo RGBA with A = grass density)."""
    g = mix(MEADOW, MEADOW_SUN, smooth(-0.15, 0.45, fbm(x, y, 0.11, 3, 20.0)))
    g = mix(g, MEADOW_SHADE, 0.55 * smooth(0.05, 0.5, fbm(x, y, 0.16, 2, 40.0)))
    dens = 1.0
    pm = path_mask(x, y)
    if pm > 0:
        dirt = mix(PAL['dirt'], PAL['dirt_dark'], smooth(-0.3, 0.6, fbm(x, y, 0.6, 2, 9.0)))
        g = mix(g, dirt, pm)
        dens *= 1.0 - smooth(0.15, 0.7, pm)
    px, py, pr = L.POND
    d = math.hypot(x - px, y - py)
    if d < pr + 0.5:
        k = 1.0 - smooth(pr - 0.4, pr + 0.4, d)
        g = mix(g, PAL['pondbed'], k)
        dens *= 1.0 - (1.0 - smooth(pr + 0.1, pr + 0.5, d))
    sm = stream_mask(x, y)
    if sm > 0:
        g = mix(g, PAL['pondbed'], sm)
        dens *= 1.0 - smooth(0.0, 0.5, sm)
    for sx, sy, r in SITES + PADS:
        dd = math.hypot(x - sx, y - sy)
        if dd < r * 0.9:
            k = 1.0 - smooth(r * 0.55, r * 0.9, dd)
            g = mix(g, PAL['dirt_dark'], 0.55 * k)
            dens *= 1.0 - k
    # thin the grass a touch in random patches so it never looks like a carpet
    dens *= 0.75 + 0.25 * smooth(-0.4, 0.3, fbm(x, y, 0.3, 2, 77.0))
    return (g[0], g[1], g[2], max(0.0, min(1.0, dens)))


# ---------------------------------------------------------------- floating landmass generator

def floating_island(name, center, R, depth, hfn, cfn, coll, off=0.0, ns=200, nr=60, nc=28,
                    lean=(0.0, 0.0), spikes=8, seed=1, tip_round=0.0, ncs=None):
    """Builds `Ground_<name>` (grass top + lip) and `Cliff_<name>` (rocky underside).

    hfn(x, y) -> local height (x, y are local to center); cfn(x, y) -> RGBA.
    """
    rng = random.Random(seed)
    cx, cy, cz = center
    top = Builder()
    col = top.col
    bm = top.bm

    def er(th):
        return edge_r(th, R, off)

    # ---- top: polar grid
    centre_v = bm.verts.new((cx, cy, cz + hfn(0.0, 0.0)))
    rings = []
    for i in range(1, nr + 1):
        f = (i / nr) ** 0.85
        ring = []
        for j in range(ns):
            th = TAU * j / ns
            if i < nr:  # jitter interior verts so the facets look hand-placed, not gridded
                th += rng.uniform(-0.32, 0.32) * TAU / ns
                f_j = f + rng.uniform(-0.3, 0.3) / nr
            else:
                f_j = f
            r = er(th) * f_j
            x, y = r * math.cos(th), r * math.sin(th)
            ring.append(bm.verts.new((cx + x, cy + y, cz + hfn(x, y))))
        rings.append(ring)
    # ---- lip: grass rolls over the edge
    lip_spec = [(0.22, -0.12, 0.6), (0.34, -0.42, 0.0), (0.26, -0.8, 0.0)]  # (out, down, density)
    for out, down, _ in lip_spec:
        ring = []
        for j in range(ns):
            th = TAU * j / ns
            r = er(th) + out
            x, y = r * math.cos(th), r * math.sin(th)
            ex, ey = er(th) * math.cos(th), er(th) * math.sin(th)
            ring.append(bm.verts.new((cx + x, cy + y, cz + hfn(ex, ey) + down)))
        rings.append(ring)

    faces = []
    for j in range(ns):
        faces.append(bm.faces.new((centre_v, rings[0][j], rings[0][(j + 1) % ns])))
    for i in range(len(rings) - 1):
        for j in range(ns):
            a, b = rings[i][j], rings[i][(j + 1) % ns]
            c, d = rings[i + 1][(j + 1) % ns], rings[i + 1][j]
            faces.append(bm.faces.new((a, d, c, b)))
    faces = bmesh.ops.triangulate(bm, faces=faces, quad_method='BEAUTY')['faces']
    top.paint(faces, PAL['grass'], 'M_Ground', jit=0, smooth=False)
    nlip = len(lip_spec)
    vcol = {}
    for v in bm.verts:
        x, y = v.co.x - cx, v.co.y - cy
        c = cfn(x, y)
        ring_idx = None
        for li in range(nlip):
            if v in _ring_set(rings, nr + li):
                ring_idx = li
        if ring_idx is not None:  # lip rings: turf curling over, fading through moss and soil into the rock below
            k = (ring_idx + 1) / nlip
            dens = lip_spec[ring_idx][2] * c[3]
            if ring_idx == 0:
                c = mix(c, PAL['moss'], 0.25)
            elif ring_idx == 1:
                c = mix(mix(c, PAL['moss'], 0.45), PAL['dirt_dark'], 0.35)
            else:
                c = mix(PAL['dirt_dark'], PAL['rock_warm'], 0.45)
            c = (c[0] * (1 - 0.12 * k), c[1] * (1 - 0.12 * k), c[2] * (1 - 0.12 * k), dens)
        vcol[v] = c
    for f in faces:
        # flat facet colour (average of its corners, nudged per face); grass density stays per vertex
        cs = [vcol[lp.vert] for lp in f.loops]
        avg = [sum(c[i] for c in cs) / len(cs) for i in range(3)]
        k = 1.0 + rng.uniform(-0.035, 0.035)
        for lp in f.loops:
            lp[col] = (avg[0] * k, avg[1] * k, avg[2] * k, vcol[lp.vert][3])
    _ring_cache.clear()
    ground = top.build(f'Ground_{name}', coll, extras={'kind': 'ground'})

    # ---- underside
    cl = Builder()
    bm = cl.bm
    ccol = cl.col
    z_lip = [cz + hfn(er(TAU * j / ns) * math.cos(TAU * j / ns), er(TAU * j / ns) * math.sin(TAU * j / ns)) - 0.75
             for j in range(ns)]
    z_top_avg = sum(z_lip) / ns
    crings = []
    ncs = ncs or max(24, ns // 4)
    dug = {}   # how far each vertex was pushed in: deep facets read as crevices
    # Broad irregular folds extend the rock downward as part of the same shell.
    # Their strength fades to zero at both ends, keeping the lip and tip intact.
    lobes = [(TAU * (i + rng.uniform(-0.28, 0.28)) / max(1, spikes),
              rng.uniform(0.70, 1.0), rng.uniform(0.78, 0.88)) for i in range(spikes)]
    for k in range(nc):
        u = k / nc
        t = 0.45 * u + 0.55 * u * u   # rings packed toward the top, where the cliff is seen most
        prof = max(0.0, math.cos(t * math.pi / 2)) ** 0.78
        if tip_round:
            prof = max(prof, tip_round * (1 - t))
        if k == 1:  # a near-vertical cliff band right under the lip
            prof = 0.99
        ring = []
        for j in range(ncs):
            th = TAU * j / ncs
            jj = int(j * ns / ncs)
            zl = z_lip[jj]
            z = zl * (1 - t) + (z_top_avg - depth) * t if k > 0 else zl
            fold = max((strength * max(0.0, math.cos((th - angle) / 2)) ** 24
                        for angle, strength, _ in lobes), default=0.0)
            spur = max((strength * max(0.0, math.cos((th - angle) / 2)) ** 80
                        * math.exp(-((t - level) / 0.105) ** 2) * (1.0 - smooth(0.92, 1.0, t))
                        for angle, strength, level in lobes), default=0.0)
            z -= depth * (0.11 * math.sin(math.pi * t) ** 2 * fold + 0.32 * spur)
            r_e = (er(th) + 0.2) * prof + depth * 0.056 * spur
            p = (math.cos(th) * r_e, math.sin(th) * r_e, z)
            facets = n3(p, 0.32, off + 5.0, 'VORONOI_F1')
            strata = ((z * 0.42 + 0.35 * n3(p, 0.15, off)) % 1.0)
            disp = (0.9 * facets + 0.7 * strata) * (0.35 + 0.65 * prof) * min(1.0, R / 8.0)
            r = max(r_e * 0.35, r_e - disp) if k > 0 else r_e
            if k == 0:
                # the rock starts inside the turf's overhang (lip rings: +0.34 m out at -0.42, +0.26 m at -0.8), so
                # the lip's lower edge overhangs the rock face instead of leaving a dark slot between them
                r = er(th) + 0.24
                z = zl + 0.2
            lx = lean[0] * t * t * R
            ly = lean[1] * t * t * R
            vtx = bm.verts.new((cx + lx + math.cos(th) * r, cy + ly + math.sin(th) * r, z))
            dug[vtx] = disp if k > 0 else 0.0
            ring.append(vtx)
        crings.append(ring)
    tip = bm.verts.new((cx + lean[0] * R, cy + lean[1] * R, z_top_avg - depth - 0.6))
    cfaces = []
    for k in range(nc - 1):
        for j in range(ncs):
            a, b = crings[k][j], crings[k][(j + 1) % ncs]
            c, d = crings[k + 1][(j + 1) % ncs], crings[k + 1][j]
            cfaces.append(bm.faces.new((a, b, c, d)))
    for j in range(ncs):
        cfaces.append(bm.faces.new((crings[-1][j], crings[-1][(j + 1) % ncs], tip)))

    # Close the hidden top of the rock shell beneath the grassy lip.
    cap = bm.verts.new((cx, cy, z_top_avg))
    for j in range(ncs):
        cfaces.append(bm.faces.new((cap, crings[0][(j + 1) % ncs], crings[0][j])))

    bands = [PAL['rock_warm'], PAL['rock'], PAL['rock_cool'], PAL['rock_warm'], PAL['rock_dark'], PAL['rock']]
    cl.paint(cfaces, PAL['rock'], 'M_Rock', jit=0, smooth=False)
    zmin = z_top_avg - depth
    bmesh.ops.recalc_face_normals(bm, faces=cfaces)   # outward, so 'facing up' means a ledge
    for f in cfaces:
        v = f.calc_center_median()
        band = int(math.floor((v.z * 0.55 + 0.8 * n3(v, 0.12, off + 2.0)) % len(bands)))
        c = bands[band]
        depth_k = (v.z - zmin) / max(0.01, (z_top_avg - zmin))   # 1 at top, 0 at tip
        c = mix(c, PAL['moss'], 0.45 * smooth(0.9, 0.99, depth_k + 0.05 * n3(v, 0.8, off)))
        # moss collects on ledges that face up; deep facets read as darker crevices
        up = f.normal.z
        if up > 0.12:
            c = mix(c, PAL['moss'], 0.75 * smooth(0.12, 0.45, up) * (0.4 + 0.6 * depth_k))
        crev = sum(dug.get(lp.vert, 0.0) for lp in f.loops) / len(f.loops)
        k = (0.7 + 0.3 * depth_k) * (1.0 + rng.uniform(-0.05, 0.05)) * (1.0 - 0.2 * smooth(0.45, 1.1, crev))
        for lp in f.loops:
            lp[ccol] = (c[0] * k, c[1] * k, c[2] * k, 0.0)
    cliff = cl.build(f'Cliff_{name}', coll, extras={'kind': 'cliff'})
    return ground, cliff


_ring_cache = {}


def _ring_set(rings, idx):
    s = _ring_cache.get(idx)
    if s is None:
        s = set(rings[idx])
        _ring_cache[idx] = s
    return s


# ---------------------------------------------------------------- public builders

def build_main(coll):
    return floating_island('Main', (0, 0, 0), L.ISLAND_R, L.ISLAND_DEPTH,
                           lambda x, y: height(x, y), ground_color, coll, off=0.0,
                           ns=170, nr=46, nc=26, ncs=64, lean=(-0.05, 0.08), spikes=9, seed=3)


# ---------------------------------------------------------------- water

def _face_up(ob):
    """recalc_face_normals guesses on open sheets; water must face the sky."""
    me = ob.data
    if sum(p.normal.z for p in me.polygons) < 0:
        for p in me.polygons:
            p.flip()
        me.update()


def build_water(coll):
    objs = []
    # Replace the outlet arc with a chord shared by the pond and stream.
    px, py, pr = L.POND
    lvl = pond_level()
    width = 0.75
    radius = pr + 0.05
    center = Vector((px, py, 0))
    forward = (Vector((*STREAM[0], 0)) - center).normalized()
    side = Vector((-forward.y, forward.x, 0))
    mouth = center + forward * math.sqrt(radius * radius - (width / 2) ** 2)
    left, right = mouth + side * (width / 2), mouth - side * (width / 2)
    heading = math.atan2(forward.y, forward.x)
    cut_angle = math.asin(width / (2 * radius))
    b = Builder()
    bm = b.bm
    ns = 48
    c0 = bm.verts.new((px, py, lvl))
    ring = [bm.verts.new((left.x, left.y, lvl))]
    for j in range(1, ns):
        theta = heading + cut_angle + (TAU - 2 * cut_angle) * j / ns
        ring.append(bm.verts.new((px + math.cos(theta) * radius, py + math.sin(theta) * radius, lvl)))
    ring.append(bm.verts.new((right.x, right.y, lvl)))
    faces = [bm.faces.new((c0, ring[j], ring[(j + 1) % len(ring)])) for j in range(len(ring))]
    b.paint(faces, PAL['blue'], 'M_Plain', jit=0)
    pond = b.build('Water_Pond', coll, weld=False, extras={'kind': 'water', 'flow': 0})
    _face_up(pond)
    _planar_uv(pond, scale=0.25)
    objs.append(pond)

    # stream: ribbon along STREAM, then a waterfall spilling closely over the rim
    # follow STREAM up to just before the lip rolls down, subdividing for smooth terrain hug
    raw_pts = [mouth]
    for x, y in STREAM[1:]:
        p = Vector((x, y, 0))
        if math.hypot(x, y) > edge_r(math.atan2(y, x)) - 0.15:
            a0 = raw_pts[-1]
            lo, hi = 0.0, 1.0
            for _ in range(24):
                mid = (lo + hi) / 2
                q = a0.lerp(p, mid)
                if math.hypot(q.x, q.y) > edge_r(math.atan2(q.y, q.x)) - 0.15:
                    hi = mid
                else:
                    lo = mid
            raw_pts.append(a0.lerp(p, lo))
            break
        raw_pts.append(p)
    pts = [raw_pts[0]]
    for i in range(len(raw_pts) - 1):
        seg_len = (raw_pts[i + 1] - raw_pts[i]).length
        n_sub = max(1, int(math.ceil(seg_len / 0.35)))
        for s in range(1, n_sub + 1):
            pts.append(raw_pts[i].lerp(raw_pts[i + 1], s / n_sub))
    vs = []
    dist = 0.0
    bank_dist = 0.0
    for i, p in enumerate(pts):
        a = pts[max(i - 1, 0)]
        c = pts[min(i + 1, len(pts) - 1)]
        tdir = (c - a).normalized()
        nrm = side if i == 0 else Vector((-tdir.y, tdir.x, 0))
        ground_h = height(p.x, p.y, with_rim=True)
        channel_h = max(ground_h + 0.08, min(lvl - 0.02, ground_h + 0.14))
        bank_dist += (p - a).length
        hgt = lvl + (channel_h - lvl) * smooth(0.0, 0.85, bank_dist)
        if i > 0:
            prev_p, _, prev_h, _ = vs[-1]
            dist += math.hypot((p - prev_p).length, hgt - prev_h)
        vs.append((p, nrm, hgt, dist))
    # waterfall: roll smoothly over the mossy lip and fall close to the cliff
    last_p, last_n, last_h, d0 = vs[-1]
    out_dir = (pts[-1] - pts[-2]).normalized()
    fall = []
    prev_horiz, prev_drop, fall_dist = 0.0, 0.0, d0
    n_fall = 28
    for k in range(1, n_fall + 1):
        s = k / n_fall
        horiz = 1.05 * (1.0 - (1.0 - s) ** 2.4)
        drop = 0.25 * s + 12.0 * (s ** 2.6)
        fall_dist += math.hypot(horiz - prev_horiz, drop - prev_drop)
        prev_horiz, prev_drop = horiz, drop
        p = last_p + out_dir * horiz
        fall.append((p, last_n, last_h - drop, fall_dist))
    b = Builder()
    bm = b.bm
    uv = []
    row = []
    for p, nrm, h, dd in vs:
        l = bm.verts.new((p.x + nrm.x * width / 2, p.y + nrm.y * width / 2, h))
        r = bm.verts.new((p.x - nrm.x * width / 2, p.y - nrm.y * width / 2, h))
        row.append((l, r))
        uv.append(dd)
    faces = []
    for i in range(len(row) - 1):
        faces.append(bm.faces.new((row[i][0], row[i][1], row[i + 1][1], row[i + 1][0])))
    b.paint(faces, PAL['blue'], 'M_Plain', jit=0)
    stream = b.build('Water_Stream', coll, weld=False, extras={'kind': 'water', 'flow': 1})
    _face_up(stream)
    _strip_uv(stream, uv, width)
    objs.append(stream)

    b = Builder()
    bm = b.bm
    row, uv = [], []
    seq = [vs[-1]] + fall
    for k, (p, nrm, h, dd) in enumerate(seq):
        s = k / n_fall
        w = width * (1.0 + 0.45 * (s ** 1.5))
        l = bm.verts.new((p.x + nrm.x * w / 2, p.y + nrm.y * w / 2, h))
        r = bm.verts.new((p.x - nrm.x * w / 2, p.y - nrm.y * w / 2, h))
        row.append((l, r))
        uv.append(dd)
    faces = [bm.faces.new((row[i][0], row[i][1], row[i + 1][1], row[i + 1][0])) for i in range(len(row) - 1)]
    b.paint(faces, PAL['blue'], 'M_Plain', jit=0)
    fallo = b.build('Water_Fall', coll, weld=False, extras={'kind': 'water', 'flow': 2})
    _strip_uv(fallo, uv, width)
    objs.append(fallo)
    return objs


def _planar_uv(ob, scale=1.0):
    me = ob.data
    uvl = me.uv_layers.new(name='Flow')
    for lp in me.loops:
        co = me.vertices[lp.vertex_index].co
        uvl.data[lp.index].uv = (co.x * scale, co.y * scale)


def _strip_uv(ob, along, width):
    """Strip verts were created as (left, right) pairs in order: u = side, v = distance."""
    me = ob.data
    uvl = me.uv_layers.new(name='Flow')
    for lp in me.loops:
        vi = lp.vertex_index
        side = vi % 2
        idx = vi // 2
        uvl.data[lp.index].uv = (float(side), along[min(idx, len(along) - 1)] / max(width, 0.01))
