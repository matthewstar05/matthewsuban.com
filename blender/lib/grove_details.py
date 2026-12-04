"""Details seated against the grove's existing branches and roots."""
import math
import random

from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from .util import PAL, mix, srgb


def root_details(b, base, terrain_height):
    """Seat shelf fungi on the trunk and small clusters on the ground nearby."""
    tree = BVHTree.FromBMesh(b.bm)
    rng = random.Random(380)
    for a, low in ((-1.18, 0.74), (-0.49, 1.1), (0.28, 0.88), (2.05, 1.4)):
        out = Vector((math.cos(a), math.sin(a), 0))
        across = Vector((-out.y, out.x, 0))
        for i in range(3):
            h = low + i * 0.19
            source = base + out * 2.35 + across * rng.uniform(-0.24, 0.24) + Vector((0, 0, h))
            p, _, _, _ = tree.ray_cast(source, -out, 2.35)
            if p is None:
                continue
            size = rng.uniform(0.16, 0.26)
            tip = p + out * size * 0.56
            b.ico(tip + Vector((0, 0, -0.025)), size, srgb('#dfb489'), 'M_Wood', sub=2,
                  scale=(0.91, 0.89, 0.29), jit=0.02, smooth=True)
            b.ico(tip + Vector((0, 0, 0.019)), size * 0.97, srgb('#af6247'), 'M_Wood',
                  sub=2, scale=(0.91, 0.89, 0.35), jit=0.055, smooth=True)

    for a, reach in ((-0.99, 2.0), (-0.35, 2.9), (-2.0, 2.7)):
        for i in range(5):
            x = base.x + math.cos(a) * reach + rng.uniform(-0.28, 0.28)
            y = base.y + math.sin(a) * reach + rng.uniform(-0.28, 0.28)
            r = rng.uniform(0.055, 0.128)
            z = terrain_height(x, y) - 0.015
            height = r * rng.uniform(1.25, 2.1)
            b.cyl((x, y, z), r * 0.25, r * 0.18, height, PAL['plaster_shade'],
                  'M_Wood', seg=7, jit=0.02)
            b.ico((x, y, z + height), r, mix(srgb('#bc6556'), srgb('#dda67f'), rng.random()),
                  'M_Wood', sub=2, scale=(1, 1, 0.55), jit=0.03, smooth=True)


def garland_tie(b, tree_point, rope_point):
    b.tube([tree_point, tree_point.lerp(rope_point, 0.45) + Vector((0.035, 0, 0)),
            rope_point], [0.027, 0.023, 0.018], PAL['rope'], seg=6, jit=0)
    b.ico(rope_point, 0.043, PAL['rope'], sub=2, jit=0)


def photo_details(b, F, i):
    corner = srgb('#735849')
    for sign in (-1, 1):
        z = -0.457
        b.extrude([(sign * 0.146, z), (sign * 0.192, z + 0.005),
                   (sign * 0.198, z + 0.048), (sign * 0.171, z + 0.063)],
                  0.003, corner, 'M_Wood',
                  frame=F @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((0, 0, 0.013)), jit=0)
    tape = (PAL['pink'], PAL['roof_teal'], PAL['canvas'])[i % 3]
    b.box((0.105 if i % 2 else -0.107, -0.0155, -0.052),
          (0.103, 0.007, 0.036), tape, mtx=F @ Matrix.Rotation(-0.11 if i % 2 else 0.1, 4, 'Y'), jit=0)
    b.cyl((0, -0.028, -0.01), 0.019, 0.019, 0.012,
          PAL['metal'], seg=10, rot=Matrix.Rotation(math.pi / 2, 4, 'X'), mtx=F)


def film_details(b, low, reel):
    cage = srgb('#8b664f')
    for i in range(6):
        a = (i + 0.5) * math.tau / 6
        points = [low + Vector((math.cos(a) * r, math.sin(a) * r, z))
                  for r, z in ((0.23, -0.29), (0.238, -0.17), (0.243, 0.13), (0.23, 0.30))]
        b.tube(points, [0.015, 0.012, 0.012, 0.015], cage, 'M_Wood', seg=5, jit=0)
    for z in (-0.352, 0.325):
        b.ring(0.312, 0.269, 0.016, PAL['brass'], 'M_Wood', seg=18,
               frame=Matrix.Translation(low + Vector((0, 0, z))), jit=0)
    b.ring(0.229, 0.194, 0.014, PAL['metal'], seg=24,
           frame=reel @ Matrix.Translation((0, 0, 0.033)), jit=0)
    for i in range(3):
        a = i * math.tau / 3
        center = Matrix.Translation((math.cos(a) * 0.12, math.sin(a) * 0.12, 0.048))
        b.ring(0.056, 0.040, 0.009, PAL['brass'], seg=12, frame=reel @ center, jit=0)
    tag = Matrix.Translation(low + Vector((0, 0, -0.45)))
    b.tube([tag @ Vector(p) for p in ((0, 0, 0.12), (0.015, 0, 0.02), (0, 0, -0.035))],
           [0.012, 0.010, 0.008], PAL['rope'], seg=5, jit=0)
    b.ico(tag @ Vector((0, 0, -0.06)), 0.051, PAL['red'], sub=2, scale=(0.74, 0.74, 1.3), jit=0)
