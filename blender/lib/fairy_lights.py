"""Low catenary wires tied into the path-lamp collars."""
import math

from mathutils import Vector

from .util import PAL, srgb

# The branches follow the paths through the plaza without spanning the tree canopy.
CONNECTIONS = ((0, 1, 0.0), (1, 2, 0.6), (2, 6, 0.0),
               (1, 3, 0.3), (3, 4, 0.0))


def routes(posts, height):
    for start, end, bend in CONNECTIONS:
        # Start inside each collar so the cable leaves along its actual span,
        # without an outward stub that forces a sharp bend near the post.
        a = posts[start] @ Vector((0, 0, 1.62))
        b = posts[end] @ Vector((0, 0, 1.62))
        delta = b - a
        side = Vector((-delta.y, delta.x, 0)).normalized()

        def arc(t):
            return a.lerp(b, t) + side * (bend * math.sin(math.pi * t))

        n = max(6, math.ceil(delta.length / 0.34))
        sag = 0.35
        for k in range(1, n * 4):
            t = k / (n * 4)
            point = arc(t)
            clearance = point.z - height(point.x, point.y) - 0.25
            sag = min(sag, max(0.0, clearance) / (4 * t * (1 - t)))
        points = []
        for k in range(n + 1):
            t = k / n
            point = arc(t)
            point.z -= sag * 4 * t * (1 - t)
            points.append(point)
        yield points


def build(b, g, posts, height):
    colors = (srgb('#ffc482'), srgb('#eeb279'), srgb('#ffd29a'))
    for points in routes(posts, height):
        b.tube(points, [0.010] * len(points), PAL['black'], seg=4, jit=0)
        for k, point in enumerate(points[1:-1]):
            g.ico(point - Vector((0, 0, 0.05)), 0.045, colors[k % len(colors)], 'M_Glow', sub=1, jit=0)
