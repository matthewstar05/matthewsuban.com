"""Hand-shaped terracotta and small domestic details for the About cottage."""
import math
import random

from mathutils import Matrix, Vector

from .util import PAL, mix, srgb


CLAY = tuple(map(srgb, ('#b95a47', '#c86c50', '#d58261', '#ce7457', '#d07857', '#bd634d')))
TIMBER = srgb('#79513c')
SAGE = srgb('#62846e')


def _tile(b, frame, heel, length, y0, y1, color, rng):
    """A rounded tile with a raised nose, a shallow crown, and a thinner heel."""
    width = y1 - y0
    chamfer = min(0.024, width * 0.17)
    skew = rng.uniform(-0.014, 0.014)
    lift = rng.uniform(-0.004, 0.004)
    # Each strip spans the tile width. The underside follows the profile and
    # clears the buried heel of the lower course.
    profile = ((0, 0.098, chamfer), (0.065, 0.109, 0),
               (0.76, 0.048, 0), (1, 0.031, chamfer * 0.5))
    top = []
    for t, z, inset in profile:
        for j, y in enumerate((y0 + inset, (y0 + y1) / 2, y1 - inset)):
            top.append((heel + t * length + skew * (j - 1) * (1 - t),
                        y, z + lift - (0.010 if j != 1 else 0)))
    n = len(top)
    verts = top + [(x, y, z - 0.038) for x, y, z in top]
    grid = [(i, i + 1, i + 4, i + 3) for i in (0, 1, 3, 4, 6, 7)]
    rim = (0, 1, 2, 5, 8, 11, 10, 9, 6, 3)
    faces = grid + [tuple(i + n for i in reversed(f)) for f in grid]
    faces += [(i, i + n, j + n, j) for i, j in zip(rim, rim[1:] + rim[:1])]
    fs = b.mesh(verts, faces, color, 'M_CottageClay', mtx=frame, jit=0)
    for i, face in enumerate(fs[:6]):
        shade = mix(color, CLAY[2 if i % 2 == 0 else 0], 0.12)
        for lp in face.loops:
            lp[b.col] = shade


def roof_plane(b, transform, p0, p1, half, courses, columns, rng, verge=True):
    """Slope frame runs eave to ridge, with its Z normal facing up."""
    length = math.dist(p0, p1)
    tilt = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
    F = transform @ Matrix.Translation((p0[0], 0, p0[1])) @ Matrix.Rotation(-tilt, 4, 'Y')
    # End both decks on a vertical cut so their thickness cannot cross the ridge.
    thickness = 0.12
    ridge = length - 0.006 / math.cos(tilt)
    bottom_ridge = ridge - thickness * math.tan(tilt)
    deck = [(0, -half, -thickness), (bottom_ridge, -half, -thickness),
            (bottom_ridge, half, -thickness), (0, half, -thickness),
            (0, -half, 0), (ridge, -half, 0), (ridge, half, 0), (0, half, 0)]
    b.mesh(deck, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4),
                  (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
           TIMBER, 'M_Wood', mtx=F, jit=0)
    step = length / courses
    pitch = (2 * half - 0.09) / columns
    lo, hi = -half + 0.045, half - 0.045
    for row in range(courses):
        # The long edges alternate by half a tile. Cut the verge tiles
        # against the actual eave width instead of changing their spacing.
        seams = [lo, *[lo + (k - 0.5 * (row % 2)) * pitch + rng.uniform(-0.019, 0.019)
                       for k in range(1, columns + row % 2)], hi]
        for k, (left, right) in enumerate(zip(seams, seams[1:])):
            pos = row * step + (rng.uniform(-0.008, 0.008) if row else 0)
            end = min(length, (row + 1.24) * step)
            color = rng.choice(CLAY)
            if row < 3 and (k <= 1 or k >= len(seams) - 3) and rng.random() < 0.43:
                color = mix(color, srgb('#958261'), rng.uniform(0.18, 0.43))
            _tile(b, F, pos, end - pos, left + 0.008, right - 0.008, color, rng)
    b.box((0.025, 0, -0.046), (0.14, half * 2 + 0.03, 0.18),
          TIMBER, 'M_Wood', bevel=0.015, mtx=F)
    if verge:
        verge_length = ridge - 0.125 * math.tan(tilt)
        for sign in (-1, 1):
            b.box(((verge_length + 0.008) / 2, sign * (half + 0.025), -0.025),
                  (verge_length - 0.008, 0.13, 0.20), TIMBER, 'M_Wood', bevel=0.015, mtx=F)
            b.box((length / 2, sign * (half + 0.055), 0.048),
                  (length - 0.025, 0.09, 0.043), PAL['wood'], 'M_Wood', mtx=F)
    return F


def ridge(b, M, half, height, count, size=1.0):
    """Short half-round ridge caps with closed ends and a raised lip."""
    step = 2 * half / count
    b.box((0, 0, height - 0.065 * size), (0.302 * size, 2 * half - 0.05, 0.18 * size),
          CLAY[0], 'M_CottageClay', mtx=M, jit=0)
    for i in range(count):
        y0 = -half + step * i + 0.009
        y1 = y0 + step - 0.018
        # Two arches and their flat spring line form a clay shell.
        profile = [(math.cos(a) * 0.167 * size, math.sin(a) * 0.151 * size)
                   for a in (j * math.pi / 8 for j in range(9))]
        profile += [(math.cos(a) * 0.135 * size, math.sin(a) * 0.106 * size - 0.008)
                    for a in (j * math.pi / 8 for j in range(8, -1, -1))]
        verts = [(x, y, height + z) for y in (y0, y0 + 0.038 * size, y1)
                 for x, z in profile]
        n = len(profile)
        for j in range(n):
            x, y, z = verts[n + j]
            verts[n + j] = (x * 1.025, y, height + (z - height) * 1.045)
        faces = [tuple(range(n - 1, -1, -1)), tuple(range(2 * n, 3 * n))]
        for start in (0, n):
            faces.extend((start + j, start + (j + 1) % n, start + n + (j + 1) % n, start + n + j)
                         for j in range(n))
        b.mesh(verts, faces, CLAY[1 + i % 3], 'M_CottageClay', mtx=M, jit=0)


def chimney(b, M, x, y, bottom):
    rng = random.Random(214)
    mortar = srgb('#9f8270')
    h, side, rows = 0.217, 0.67, 12
    b.box((x, y, bottom + rows * h / 2), (side, side, rows * h), mortar,
          'M_Stone', mtx=M, jit=0)
    palette = tuple(map(srgb, ('#ab6e55', '#b98367', '#925e48', '#c39676', '#a87d67')))
    for i in range(rows):
        z = bottom + (i + 0.5) * h
        for k in range(4):
            F = (M @ Matrix.Translation((x, y, 0))
                 @ Matrix.Rotation(k * math.pi / 2, 4, 'Z'))
            seams = [-0.339, -0.155 if i % 2 else 0.143, 0.339]
            for a, c in zip(seams, seams[1:]):
                b.box((0.336, (a + c) / 2, z), (0.026, c - a - 0.014, h - 0.021),
                      rng.choice(palette), 'M_Stone', bevel=0.009, mtx=F)
    top = bottom + rows * h
    for z, width, depth, col in ((top, 0.76, 0.09, mortar),
                                  (top + 0.073, 0.84, 0.10, PAL['stone_dark'])):
        b.box((x, y, z), (width, width, depth), col, 'M_Stone',
              bevel=0.022, mtx=M)
    for r, inner, z, h in ((0.167, 0.111, top + 0.115, 0.26),
                            (0.19, 0.105, top + 0.355, 0.080)):
        b.ring(r, inner, h, CLAY[0], 'M_CottageClay', seg=18,
               frame=M @ Matrix.Translation((x, y, z)), jit=0)
    return top + 0.49


def planter(b, F, u, v, width, seed):
    """Sawn cedar boards, soil, branching foliage and cupped blossoms."""
    rng = random.Random(seed)
    leaf_rng = random.Random(seed + 72)
    for i, z in enumerate((v - 0.047, v + 0.032)):
        b.box((u, z, 0.343), (width + 0.012, 0.076, 0.046),
              mix(PAL['wood'], TIMBER, i * 0.15), 'M_Wood', bevel=0.008, mtx=F)
    b.box((u, v - 0.051, 0.182), (width, 0.11, 0.304), TIMBER, 'M_Wood', mtx=F)
    b.box((u, v + 0.017, 0.197), (width - 0.075, 0.04, 0.23),
          srgb('#735640'), 'M_Wood', mtx=F)
    for sign in (-1, 1):
        b.box((u + sign * (width / 2 - 0.0295), v, 0.195), (0.041, 0.164, 0.31),
              PAL['wood'], 'M_Wood', bevel=0.008, mtx=F)
        b.beam((u + sign * width * 0.31, v - 0.17, 0.017),
               (u + sign * width * 0.31, v - 0.085, 0.29), 0.065, 0.064,
               TIMBER, mtx=F, up=(0, 1, 0))
    colors = (srgb('#e7a49f'), srgb('#db764f'), srgb('#efcd74'), srgb('#fff0d7'))
    count = round(13 * width)
    for j in range(count):
        x = u + width * (0.86 * (j + 0.5) / count - 0.43)
        start = Vector((x, v + 0.027, rng.uniform(0.15, 0.28)))
        end = start + Vector((rng.uniform(-0.095, 0.095), rng.uniform(0.13, 0.28), rng.uniform(0.04, 0.13)))
        mid = start.lerp(end, 0.51)
        b.tube([F @ start, F @ mid, F @ end], [0.011, 0.009, 0.006], SAGE, seg=5, jit=0)
        for sign in (-1, 1):
            p = mid + Vector((sign * 0.045, 0.035 + sign * 0.008, 0.035))
            b.ico(F @ p, 0.076, mix(SAGE, PAL['grass'], rng.random()), sub=1,
                  scale=(1, 0.78, 0.44 + 0.055 * math.cos(j * 0.8 + sign)),
                  noise_amt=0.08, jit=0, rng=leaf_rng)
        color = rng.choice(colors)
        phase = rng.uniform(0, math.tau)
        for i in range(5):
            a = phase + i * math.tau / 5
            p = end + Vector((math.cos(a) * 0.044, math.sin(a) * 0.045, -0.008))
            petal = ((0.035, 0.014, 0), (0.01, 0.030, 0), (-0.030, 0.013, 0),
                     (-0.026, -0.020, 0), (0.012, -0.028, 0), (0.008, 0.003, 0.021),
                     (0.0, 0, -0.013))
            b.mesh(petal, [(i, (i + 1) % 5, 5) for i in range(5)]
                   + [((i + 1) % 5, i, 6) for i in range(5)], color,
                   mtx=F @ Matrix.Translation(p) @ Matrix.Rotation(a, 4, 'Z'), jit=0)
        b.ico(F @ (end + Vector((0, 0, 0.015))), 0.025, PAL['brass'], jit=0)


def entry_details(b, F, du, dw, zb):
    paint = srgb('#84603f')
    metal = srgb('#5d5344')
    for rail in (0.35, 1.20):
        for sign in (-1, 1):
            u = du + sign * 0.385
            b.cyl((u, zb + rail, 0.080), 0.022, 0.016, 0.026, metal, seg=8, mtx=F)
    b.extrude([(-0.055, -0.11), (0.055, -0.11), (0.063, 0.075),
               (0, 0.13), (-0.063, 0.075)], 0.025, PAL['brass'],
              frame=F @ Matrix.Translation((du - 0.32, zb + 0.84, 0.044)), jit=0)
    for i in range(4):
        x = du - 0.385 * dw + i * dw / 4
        lo, hi = zb + 0.52, zb + 1.09
        for sign in (-1, 1):
            b.tube([F @ Vector((x + sign * 0.027, lo, 0.041)),
                    F @ Vector((x + sign * 0.019, (lo + hi) / 2, 0.040)),
                    F @ Vector((x + sign * 0.037, hi, 0.038))],
                   [0.003, 0.006, 0.003], paint, 'M_Wood', seg=4, jit=0)


def lantern_cage(b, M, p):
    iron = srgb('#655347')
    for z, r in ((p.z - 0.136, 0.081), (p.z + 0.128, 0.09)):
        b.ring(r + 0.024, r - 0.011, 0.032, iron, 'M_Wood',
               seg=8, frame=M @ Matrix.Translation((p.x, p.y, z)), jit=0)
    for i in range(4):
        a = (i + 0.5) * math.tau / 4
        pts = [(p.x + r * math.cos(a), p.y + r * math.sin(a), p.z + z)
               for r, z in ((0.080, -0.131), (0.134, -0.002), (0.087, 0.143))]
        b.tube([M @ Vector(v) for v in pts], [0.013, 0.010, 0.013], iron, 'M_Wood', seg=6, jit=0)
