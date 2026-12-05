"""Export what the island map draws (task 29, redrawn as an inked fantasy map): src/assets/map/drawing.json.

  blender -b --factory-startup -P blender/render_map.py      (npm run map)

The site draws the map itself, in SVG (src/ui/map.ts), from this file: the coastline (the same rim function the
terrain is built from), paths, the pond and its stream, the plaza, every building and prop site, trees, bushes,
lanterns and the hills. So the map always matches the island; run this whenever blender/lib/layout.py or the terrain
changes.

Map space: 1000 x 1000, origin top-left. The map's up is the overview camera's view: it looks along Blender's
(-1, +1), so a point (x, y) lands at u = 500 + k (x + y) / sqrt 2, v = 500 - k (y - x) / sqrt 2, with k = 1000 / 46
(46 metres across the sheet). Blender's +y (north) points up and to the right.
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import layout as L      # noqa: E402
from lib import terrain as T     # noqa: E402

OUT = os.path.join(HERE, '..', 'src', 'assets', 'map', 'drawing.json')
SIZE = 1000
METRES = 46.0                    # across the sheet: the island (30 m) and the pier, with room round it
UP_DEG = 45.0
K = SIZE / METRES
S2 = math.sqrt(2)


def uv(x, y):
    return [round(SIZE / 2 + K * (x + y) / S2, 1), round(SIZE / 2 - K * (y - x) / S2, 1)]


def heading(deg):
    """A Blender heading (degrees, 0 = +x) as an angle on the map (radians, 0 = right, clockwise positive)."""
    a = math.radians(deg)
    dx, dy = math.cos(a), math.sin(a)
    du, dv = (dx + dy) / S2, -(dy - dx) / S2
    return round(math.atan2(dv, du), 4)


def main():
    coast = []
    for i in range(240):
        th = i * math.tau / 240
        r = T.edge_r(th)
        coast.append(uv(r * math.cos(th), r * math.sin(th)))
    # hills: the bumps terrain.height_base adds (centre, height in metres, spread), plus a sampled heightfield
    hills = [[*uv(0.5, 13.2), 4.0, round(5.0 * K, 1)], [*uv(-10.0, 8.0), 3.0, round(4.2 * K, 1)],
             [*uv(12.0, 9.5), 1.6, round(3.4 * K, 1)], [*uv(*L.TREE), 1.8, round(3.6 * K, 1)]]
    px, py, hd = L.PIER
    data = {
        'size': SIZE, 'metres': METRES, 'up_deg': UP_DEG, 'k': round(K, 4),
        'coast': coast,
        'paths': [[uv(x, y) for x, y in p] for p in L.PATHS], 'path_w': round(L.PATH_W * K, 1),
        'stream': [uv(x, y) for x, y in T.STREAM],
        'pond': [*uv(L.POND[0], L.POND[1]), round(L.POND[2] * K, 1)],
        'plaza': [*uv(L.PLAZA[0], L.PLAZA[1]), round(L.PLAZA[2] * K, 1)],
        'sites': {
            'about': {'at': uv(*L.COTTAGE[:2]), 'r': round(L.COTTAGE[2] * K, 1)},
            'projects': {'at': uv(*L.WORKSHOP[:2]), 'r': round(L.WORKSHOP[2] * K, 1)},
            'windmill': {'at': uv(*L.WINDMILL[:2]), 'r': round(L.WINDMILL[2] * K, 1)},
            'creative': {'at': uv(*L.TREE)},
            'contact': {'at': uv(*L.MAILBOX)},
            'chess': {'at': uv(*L.CHESS)},
            'games': {'at': uv(*L.ARCADE)},
            'studio': {'at': uv(*L.STUDIO_NOOK)},
            'map': {'at': uv(*L.PLAZA[:2])},
            'pier': {'at': uv(px, py), 'heading': heading(hd), 'length': round(5.4 * K, 1), 'width': round(1.7 * K, 1)},
        },
        'lanterns': [uv(x, y) for x, y in L.LANTERNS],
        'trees': [[*uv(x, y), s] for x, y, s in L.SMALL_TREES] + [[*uv(x, y), 0.8 if k == 'tree' else 0.6]
                                                                  for x, y, k in L.EDGE_DECOR if k.startswith('tree')],
        'bushes': [[*uv(x, y), s] for x, y, s in L.BUSHES],
        'rocks': [uv(x, y) for x, y, k in L.EDGE_DECOR if k == 'rocks'],
        'hills': hills,
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump(data, f, separators=(',', ':'))
        f.write('\n')
    print(f'[map] {OUT}: {os.path.getsize(OUT) / 1e3:.1f} KB')


main()
