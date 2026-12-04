"""Low catenary wires tied to the back of the path-lamp collars."""
import math

from mathutils import Vector

from .util import PAL, srgb

# The branches follow the paths through the plaza without spanning the tree canopy.
CONNECTIONS = ((0, 1, 0.0), (1, 2, 0.6), (2, 6, 0.0),
               (1, 3, 0.3), (3, 4, 0.0))


def routes(posts, height):
    neighbors = {i: [] for i in range(len(posts))}
    for start, end, _ in CONNECTIONS:
        neighbors[start].append(end)
        neighbors[end].append(start)
    ties = {}
    for index, links in neighbors.items():
        frame = posts[index]
        inverse = frame.inverted()
        links.sort(key=lambda other: (inverse @ posts[other].translation).y)
        for port, other in enumerate(links):
            offset = port - (len(links) - 1) / 2
            ties[index, other] = (
                frame @ Vector((-0.047, offset * 0.035, 1.62)),
                frame @ Vector((-0.65, offset * 0.10, 1.62)),
            )

    for start, end, bend in CONNECTIONS:
        (tie_a, a), (tie_b, b) = ties[start, end], ties[end, start]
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
        yield [tie_a, *points, tie_b]


def build(b, g, posts, height):
    colors = (srgb('#ffc482'), srgb('#eeb279'), srgb('#ffd29a'))
    for points in routes(posts, height):
        b.tube(points, [0.010] * len(points), PAL['black'], seg=4, jit=0)
        for k, point in enumerate(points[2:-2]):
            g.ico(point - Vector((0, 0, 0.05)), 0.045, colors[k % len(colors)], 'M_Glow', sub=1, jit=0)
